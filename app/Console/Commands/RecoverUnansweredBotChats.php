<?php

namespace App\Console\Commands;

use App\Http\Controllers\WhatsAppController;
use App\Models\Chat;
use App\Models\Message;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class RecoverUnansweredBotChats extends Command
{
    protected $signature = 'bot:recover-unanswered-chats
        {--dry-run : Solo muestra que chats se recuperarian}
        {--min-age=3 : Minutos sin respuesta antes de actuar}
        {--max-age=90 : No actua sobre mensajes mas viejos que estos minutos}
        {--limit=15 : Maximo de chats por corrida}';

    protected $description = 'Reintenta la respuesta del bot en chats de WhatsApp que quedaron sin responder (por ejemplo, por un corte de conexion)';

    private const MAX_ATTEMPTS = 3;

    private const RETRY_SPACING_MINUTES = 2;

    public function handle(WhatsAppController $whatsApp): int
    {
        $minAge = max(1, (int) $this->option('min-age'));
        $maxAge = max($minAge + 1, (int) $this->option('max-age'));
        $dryRun = (bool) $this->option('dry-run');

        $candidates = Chat::query()
            ->where('channel', 'whatsapp')
            ->where('status', Chat::STATUS_OPEN)
            ->where('attention_status', Chat::ATTENTION_BOT)
            ->where('bot_enabled', true)
            ->whereNull('operator_id')
            ->whereBetween('last_user_message_at', [now()->subMinutes($maxAge), now()->subMinutes($minAge)])
            ->orderBy('last_user_message_at')
            ->limit(max(1, (int) $this->option('limit')) * 3)
            ->get();

        $pending = [];
        foreach ($candidates as $chat) {
            $last = Message::query()->where('chat_id', $chat->id)->orderByDesc('id')->first();
            // Sin respuesta: el ultimo mensaje del chat es del paciente.
            if ($last && $last->sender === 'contact' && $last->created_at <= now()->subMinutes($minAge)) {
                $pending[] = [$chat, $last];
            }
            if (count($pending) >= (int) $this->option('limit')) {
                break;
            }
        }

        if ($dryRun) {
            $this->info('Dry run: '.count($pending).' chats sin respuesta entre '.$minAge.' y '.$maxAge.' minutos.');
            foreach ($pending as [$chat]) {
                $this->line("  chat {$chat->id}");
            }

            return self::SUCCESS;
        }

        if ($pending === []) {
            return self::SUCCESS;
        }

        // Si todavia no hay conexion con WhatsApp, reintentar solo suma esperas de 10 segundos.
        if (! $this->whatsAppReachable()) {
            Log::info('Recuperacion de chats sin respuesta: WhatsApp no responde, se reintenta en la proxima corrida.', ['chats' => count($pending)]);

            return self::SUCCESS;
        }

        $processed = 0;
        foreach ($pending as [$chat, $last]) {
            try {
                if ($this->recover($whatsApp, $chat, $last)) {
                    $processed++;
                }
            } catch (\Throwable $e) {
                Log::error('Error recuperando un chat sin respuesta.', ['chat_id' => $chat->id, 'error' => $e->getMessage()]);
            }
        }

        $this->info("Chats sin respuesta procesados: {$processed}.");

        return self::SUCCESS;
    }

    private function recover(WhatsAppController $whatsApp, Chat $chat, Message $last): bool
    {
        $chat->refresh();
        $state = is_array($chat->bot_state) ? $chat->bot_state : [];
        $recovery = is_array($state['recuperacion'] ?? null) ? $state['recuperacion'] : [];
        $attempts = (int) ($recovery['intentos'] ?? 0);
        $lastAttempt = isset($recovery['ultimo']) ? Carbon::parse($recovery['ultimo']) : null;

        // Otro proceso pudo responder o el paciente escribir de nuevo desde que se armo la lista.
        $newest = Message::query()->where('chat_id', $chat->id)->orderByDesc('id')->value('id');
        if ((int) $newest !== (int) $last->id
            || $chat->status !== Chat::STATUS_OPEN
            || $chat->attention_status !== Chat::ATTENTION_BOT
            || ! $chat->bot_enabled
            || $chat->operator_id !== null) {
            return false;
        }

        if ($lastAttempt && $lastAttempt->gt(now()->subMinutes(self::RETRY_SPACING_MINUTES))) {
            return false;
        }

        $flow = $chat->bot_flow_id ? \App\Models\BotFlow::find($chat->bot_flow_id) : null;
        $atStart = $flow
            && (int) $chat->bot_node_id === (int) $flow->start_node_id
            && empty($state['pending_input']);

        // Mitad del flujo, o varios intentos fallidos: lo toma un operador.
        if (! $atStart || $attempts >= self::MAX_ATTEMPTS) {
            $whatsApp->markChatWithoutReply($chat);

            return true;
        }

        $state['recuperacion'] = ['intentos' => $attempts + 1, 'ultimo' => now()->toIso8601String()];
        $chat->bot_state = $state;
        $chat->save();

        $whatsApp->retryUnansweredBot($chat, $last);

        return true;
    }

    private function whatsAppReachable(): bool
    {
        try {
            // Cualquier respuesta HTTP (incluso 400) indica que hay conexion.
            Http::timeout(4)->get('https://graph.facebook.com/');

            return true;
        } catch (\Throwable) {
            return false;
        }
    }
}
