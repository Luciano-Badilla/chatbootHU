<?php

namespace App\Services;

use App\Models\BotFlow;
use App\Models\Chat;
use App\Models\Message;
use App\Models\SystemSetting;
use Carbon\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use PhpMqtt\Client\ConnectionSettings;
use PhpMqtt\Client\MqttClient;

class BotInactivityService
{
    public const SETTING_NOTICE_MINUTES = 'bot.no_operators_notice_minutes';
    public const SETTING_NOTICE_MESSAGE = 'bot.no_operators_message';

    public const DEFAULT_NOTICE_MINUTES = '5';
    public const DEFAULT_NOTICE_MESSAGE = 'Por el momento no hay operadores disponibles. Tu consulta quedó registrada y te van a responder apenas alguien pueda atenderte.';

    /** Pasado este tiempo desde su último mensaje, el paciente probablemente ya se fue: no se le avisa. */
    public const NOTICE_MAX_WAIT_MINUTES = 120;

    private ?array $runtimeSettingsCache = null;

    public function __construct(
        private readonly AuditService $auditService,
        private readonly ChatAssignmentService $chatAssignmentService,
        private readonly WebchatFlowResolver $webchatFlowResolver,
    ) {}

    public function processExpiredChat(Chat $chat, ?BotFlow $flow = null): bool
    {
        $chat->refresh();

        if ($this->isWhatsAppFlowDisabled($chat)) {
            return false;
        }

        if ($chat->status !== Chat::STATUS_OPEN
            || $chat->attention_status === Chat::ATTENTION_ARCHIVED
            || $chat->operator_id !== null
            || ! $chat->bot_enabled
            || ! in_array($chat->attention_status, [null, Chat::ATTENTION_BOT], true)) {
            return false;
        }

        $flow = $flow ?? ($chat->bot_flow_id ? BotFlow::find($chat->bot_flow_id) : null) ?? $this->getDefaultFlow($chat->channel ?? 'whatsapp');

        if (!$flow || !$this->shouldResetByTimeout($chat, $flow)) {
            return false;
        }

        $chat->loadMissing('operator');
        $reason = 'inactivity_timeout';
        $before = [
            'bot_enabled' => (bool) $chat->bot_enabled,
            'operator_id' => $chat->operator_id ? (int) $chat->operator_id : null,
            'operator_name' => $chat->operator?->name,
            'status' => $chat->status,
            'attention_status' => $chat->attention_status,
            'bot_node_id' => $chat->bot_node_id,
        ];
        $before['operator_name'] = $chat->operator?->name;
        $previousOperatorId = $chat->operator_id;
        $claimed = Chat::query()
            ->whereKey($chat->id)
            ->where('status', Chat::STATUS_OPEN)
            ->whereNull('operator_id')
            ->where('bot_enabled', true)
            ->where(function ($query) {
                $query->whereNull('attention_status')->orWhere('attention_status', Chat::ATTENTION_BOT);
            })
            ->where('last_user_message_at', '<=', now()->subMinutes($this->inactivityTimeoutMinutes()))
            ->update([
                'status' => Chat::STATUS_CLOSED,
                'attention_status' => Chat::ATTENTION_ARCHIVED,
                'closed_at' => now(),
                'closed_by' => 'system',
                'closed_by_user_id' => null,
                'updated_at' => now(),
            ]);

        if ($claimed !== 1) {
            return false;
        }

        $chat->refresh();
        $this->resetChatToStartFromFlow($chat, $flow, $reason);
        $chat->last_operator_id = $previousOperatorId ?? $chat->last_operator_id;
        $chat->last_operator_message_at = null;
        $chat->operator_id = null;
        $chat->assigned_at = null;
        $chat->status = Chat::STATUS_CLOSED;
        $chat->attention_status = Chat::ATTENTION_ARCHIVED;
        $chat->closed_at = now();
        $chat->closed_by = 'system';
        $chat->closed_by_user_id = null;
        $chat->save();
        $chat->loadMissing('contact', 'operator', 'lastOperator');

        $message = trim($this->inactivityTimeoutMessage());
        $sentMessage = null;
        if ($message !== '') {
            try {
                if ($chat->channel === 'webchat') {
                    $sentMessage = app(\App\Http\Controllers\WhatsAppController::class)->sendWebchatSystemMessage($chat, $message);
                } else {
                    $sentMessage = $this->sendWhatsAppText($chat, $message, 'user', 'bot', 'text');
                }
            } catch (\Throwable $e) {
                Log::warning('No se pudo enviar el mensaje de inactividad.', [
                    'chat_id' => $chat->id,
                    'channel' => $chat->channel,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        $chat->loadMissing('contact', 'operator', 'lastOperator');

        $this->chatAssignmentService->assignAllPending();

        $this->auditService->recordChatAction(
            'bot_inactivity_archived',
            'Finalizo la atencion y archivo el chat por inactividad',
            $chat,
            null,
            [
                'before' => [
                    'operator_id' => $previousOperatorId ? (int) $previousOperatorId : null,
                    'bot_enabled' => $before['bot_enabled'],
                    'operator_name' => $before['operator_name'],
                    'status' => $before['status'],
                    'attention_status' => $before['attention_status'],
                    'bot_node_id' => $before['bot_node_id'],
                ],
                'after' => [
                    'operator_id' => null,
                    'status' => Chat::STATUS_CLOSED,
                    'attention_status' => Chat::ATTENTION_ARCHIVED,
                    'bot_enabled' => (bool) $chat->bot_enabled,
                    'bot_node_id' => $chat->bot_node_id,
                ],
                'meta' => [
                    'reason' => $reason,
                    'flow_id' => $flow->id,
                    'start_node_id' => $flow->start_node_id,
                    'closed_by' => 'system',
                    'closed_by_user_id' => null,
                    'last_operator_id' => $chat->last_operator_id ? (int) $chat->last_operator_id : null,
                    'timeout_message_id' => $sentMessage?->id,
                ],
            ],
        );
        $this->publishArchivedChatStatus($chat);

        return true;
    }

    public function processExpiredOperatorChat(Chat $chat): bool
    {
        $chat->refresh();

        if ($chat->status !== Chat::STATUS_OPEN
            || $chat->attention_status !== Chat::ATTENTION_ASSIGNED
            || $chat->operator_id === null
            || ! $chat->last_operator_message_at
            || $chat->last_operator_message_at->gt(now()->subMinutes($this->inactivityTimeoutMinutes()))) {
            return false;
        }

        $flow = $this->getDefaultFlow($chat->channel ?? 'whatsapp');
        if (! $flow?->start_node_id) {
            $flow = null;
        }

        $chat->loadMissing('contact', 'operator');
        $previousOperatorId = $chat->operator_id;
        $operatorName = $chat->operator?->name;
        $botWasEnabled = (bool) $chat->bot_enabled;
        $attentionSeconds = $chat->assigned_at
            ? max(0, (int) $chat->assigned_at->diffInSeconds(now()))
            : null;
        $claimed = Chat::query()
            ->whereKey($chat->id)
            ->where('status', Chat::STATUS_OPEN)
            ->where('attention_status', Chat::ATTENTION_ASSIGNED)
            ->where('operator_id', $previousOperatorId)
            ->where('last_operator_message_at', '<=', now()->subMinutes($this->inactivityTimeoutMinutes()))
            ->update([
                'last_operator_id' => $previousOperatorId,
                'last_operator_message_at' => null,
                'operator_id' => null,
                'assigned_at' => null,
                'status' => Chat::STATUS_CLOSED,
                'attention_status' => Chat::ATTENTION_ARCHIVED,
                'closed_at' => now(),
                'closed_by' => 'system',
                'closed_by_user_id' => null,
                'updated_at' => now(),
            ]);

        if ($claimed !== 1) {
            return false;
        }

        $chat->refresh();
        if ($flow) {
            $this->resetChatToStartFromFlow($chat, $flow, 'operator_inactivity_timeout');
        } else {
            $chat->bot_enabled = false;
        }
        $chat->last_operator_id = $previousOperatorId;
        $chat->last_operator_message_at = null;
        $chat->operator_id = null;
        $chat->assigned_at = null;
        $chat->status = Chat::STATUS_CLOSED;
        $chat->attention_status = Chat::ATTENTION_ARCHIVED;
        $chat->closed_at = now();
        $chat->closed_by = 'system';
        $chat->closed_by_user_id = null;
        $chat->save();
        $chat->loadMissing('contact', 'operator', 'lastOperator');

        $message = trim($this->inactivityTimeoutMessage());
        $sentMessage = null;
        if ($message !== '') {
            try {
                if ($chat->channel === 'webchat') {
                    $sentMessage = app(\App\Http\Controllers\WhatsAppController::class)->sendWebchatSystemMessage($chat, $message);
                } else {
                    $sentMessage = $this->sendWhatsAppText($chat, $message, 'user', 'bot', 'text');
                }
            } catch (\Throwable $e) {
                Log::warning('No se pudo enviar el mensaje de inactividad al cerrar una atencion.', [
                    'chat_id' => $chat->id,
                    'channel' => $chat->channel,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        $this->chatAssignmentService->assignAllPending();

        $this->auditService->recordChatAction(
            'operator_inactivity_archived',
            'Finalizo la atencion y archivo el chat por falta de respuesta del paciente',
            $chat,
            null,
            [
                'before' => [
                    'operator_id' => (int) $previousOperatorId,
                    'operator_name' => $operatorName,
                    'status' => Chat::STATUS_OPEN,
                    'attention_status' => Chat::ATTENTION_ASSIGNED,
                    'bot_enabled' => $botWasEnabled,
                ],
                'after' => [
                    'operator_id' => null,
                    'last_operator_id' => (int) $previousOperatorId,
                    'status' => Chat::STATUS_CLOSED,
                    'attention_status' => Chat::ATTENTION_ARCHIVED,
                    'bot_enabled' => (bool) $chat->bot_enabled,
                    'bot_node_id' => $chat->bot_node_id,
                ],
                'meta' => [
                    'reason' => 'operator_inactivity_timeout',
                    'flow_id' => $flow?->id,
                    'start_node_id' => $flow?->start_node_id,
                    'closed_by' => 'system',
                    'closed_by_user_id' => null,
                    'last_operator_id' => (int) $previousOperatorId,
                    'timeout_message_id' => $sentMessage?->id,
                    'timeout_minutes' => $this->inactivityTimeoutMinutes(),
                    'attention_seconds' => $attentionSeconds,
                ],
            ],
        );
        $this->publishArchivedChatStatus($chat);

        return true;
    }

    private function publishArchivedChatStatus(Chat $chat): void
    {
        $host = config('mqtt.host');
        if (!$host) {
            Log::warning('MQTT host not configured for inactivity archive.', ['chat_id' => $chat->id]);
            return;
        }

        try {
            $mqtt = new MqttClient((string) $host, 1883, 'laravel_inactivity_archive_'.uniqid());
            $settings = (new ConnectionSettings())->setConnectTimeout(2)->setSocketTimeout(2);
            $mqtt->connect($settings);
            $chatId = (int) $chat->id;

            $mqtt->publish('operator/chat/'.$chatId, json_encode([
                'chat_id' => $chatId,
                'active' => false,
                'operator_id' => null,
                'operator_name' => null,
                'status' => Chat::STATUS_CLOSED,
                'attention_status' => Chat::ATTENTION_ARCHIVED,
                'bot_enabled' => (bool) $chat->bot_enabled,
                'assigned_at' => null,
                'closed_at' => $chat->closed_at?->toIso8601String(),
                'closed_by' => 'system',
                'last_operator_id' => $chat->last_operator_id ? (int) $chat->last_operator_id : null,
                'last_operator_name' => $chat->lastOperator?->name,
            ], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE), 0);
            $mqtt->publish('status_bot/chat/'.$chatId, json_encode([
                'chat_id' => $chatId,
                'status' => $chat->bot_enabled ? 'enabled' : 'disabled',
                'reset' => (bool) $chat->bot_enabled,
            ]), 0);
            $mqtt->disconnect();
        } catch (\Throwable $e) {
            Log::warning('MQTT error al archivar chat por inactividad.', [
                'chat_id' => $chat->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    public function inactivityTimeoutMinutes(): int
    {
        return max(1, min(10080, (int) $this->runtimeSetting('bot.inactivity_timeout_minutes', '1440')));
    }

    public function inactivityTimeoutMessage(): string
    {
        return (string) $this->runtimeSetting(
            'bot.inactivity_timeout_message',
            'La conversacion se cerro por inactividad. Si queres continuar, escribinos nuevamente y retomamos desde el inicio.'
        );
    }

    public function getDefaultFlow(?string $channel = null): ?BotFlow
    {
        $flows = BotFlow::query()
            ->where('is_active', true)
            ->when($channel, fn ($query) => $query->whereJsonContains('channels', $channel));
        $configuredFlowId = null;

        if ($channel === 'whatsapp') {
            $configuredFlowId = SystemSetting::query()->where('key', 'whatsapp.default_flow_id')->value('value');
            if ($configuredFlowId === 'none') {
                return null;
            }
        } elseif ($channel === 'webchat') {
            $webchatFlow = $this->webchatFlowResolver->resolve($this->webchatFlowResolver->loadSettings());
            if ($webchatFlow) {
                return $webchatFlow;
            }
        }

        if ($configuredFlowId) {
            $configuredFlow = (clone $flows)->whereKey($configuredFlowId)->first();
            if ($configuredFlow) return $configuredFlow;
        }

        return (clone $flows)->where('is_default', true)->first()
            ?? $flows->orderBy('id')->first();
    }

    private function isWhatsAppFlowDisabled(Chat $chat): bool
    {
        return ($chat->channel ?? 'whatsapp') === 'whatsapp'
            && SystemSetting::query()->where('key', 'whatsapp.default_flow_id')->value('value') === 'none';
    }

    public function shouldResetByTimeout(Chat $chat, ?BotFlow $flow = null): bool
    {
        if ($chat->status !== Chat::STATUS_OPEN
            || $chat->operator_id !== null
            || ! $chat->bot_enabled
            || ! in_array($chat->attention_status, [null, Chat::ATTENTION_BOT], true)) {
            return false;
        }

        $flow = $flow ?? $this->getDefaultFlow();
        if (!$flow || !$flow->start_node_id) {
            return false;
        }

        if (!$chat->last_user_message_at) {
            return false;
        }

        if (!$this->chatHasPendingFlowProgress($chat, $flow)) {
            return false;
        }

        return Carbon::parse($chat->last_user_message_at)->diffInMinutes(now()) >= $this->inactivityTimeoutMinutes();
    }

    public function chatHasPendingFlowProgress(Chat $chat, BotFlow $flow): bool
    {
        if ((int) ($chat->bot_node_id ?? 0) !== (int) $flow->start_node_id) {
            return true;
        }

        $state = $this->getState($chat);

        if (!empty($state['pending_input'])) {
            return true;
        }

        if (!$chat->bot_enabled && !empty($state['handoff'])) {
            return true;
        }

        return false;
    }

    /** Minutos que espera un paciente sin operadores disponibles antes de recibir el aviso. */
    public function noOperatorsNoticeMinutes(): int
    {
        return max(1, min(1440, (int) $this->runtimeSetting(self::SETTING_NOTICE_MINUTES, self::DEFAULT_NOTICE_MINUTES)));
    }

    public function noOperatorsMessage(): string
    {
        return (string) $this->runtimeSetting(self::SETTING_NOTICE_MESSAGE, self::DEFAULT_NOTICE_MESSAGE);
    }

    /**
     * Qué corresponde hacer con un chat que está esperando operador, sin modificar nada:
     * - 'archive': el último mensaje fue del operador y el paciente no respondió dentro del
     *   tiempo de inactividad.
     * - 'notice': el último mensaje fue del paciente, no hay operadores disponibles y todavía
     *   no se le avisó. Esos chats quedan abiertos para que los tome el primer operador que vuelva.
     * - null: no hay nada que hacer.
     */
    public function unassignedChatAction(Chat $chat): ?string
    {
        if ($chat->status !== Chat::STATUS_OPEN
            || $chat->attention_status !== Chat::ATTENTION_PENDING_ASSIGNMENT
            || $chat->operator_id !== null) {
            return null;
        }

        $last = Message::query()
            ->where('chat_id', $chat->id)
            ->whereIn('sender_subtype', [Message::SUBTYPE_CONTACT, Message::SUBTYPE_OPERATOR])
            ->orderByDesc('id')
            ->first(['sender_subtype', 'created_at']);

        if (! $last || ! $last->created_at) {
            return null;
        }

        if ($last->sender_subtype === Message::SUBTYPE_OPERATOR) {
            return $last->created_at->lte(now()->subMinutes($this->inactivityTimeoutMinutes())) ? 'archive' : null;
        }

        $state = $this->getState($chat);
        $waitingMinutes = $last->created_at->diffInMinutes(now());

        // No se avisa a sesiones viejas: el paciente probablemente ya se fue.
        if (isset($state[Chat::STATE_NO_OPERATORS_NOTICE])
            || $waitingMinutes < $this->noOperatorsNoticeMinutes()
            || $waitingMinutes > self::NOTICE_MAX_WAIT_MINUTES) {
            return null;
        }

        return app(WebchatAvailabilityService::class)->hasAvailableOperators() ? null : 'notice';
    }

    /** Aplica la acción de unassignedChatAction(). Devuelve true si hizo algo. */
    public function processUnassignedChat(Chat $chat): bool
    {
        $chat->refresh();

        return match ($this->unassignedChatAction($chat)) {
            'archive' => $this->archiveUnassignedChat($chat),
            'notice' => $this->sendNoOperatorsNotice($chat),
            default => false,
        };
    }

    private function sendNoOperatorsNotice(Chat $chat): bool
    {
        $message = trim($this->noOperatorsMessage());
        if ($message === '') {
            return false;
        }

        $sent = $this->sendSystemText($chat, $message, 'No se pudo enviar el aviso de falta de operadores.');
        if ($sent === null) {
            return false;
        }

        $chat->refresh();
        $state = $this->getState($chat);
        $state[Chat::STATE_NO_OPERATORS_NOTICE] = now()->toIso8601String();
        $chat->bot_state = $state;
        $chat->save();

        $this->auditService->recordChatAction(
            'unassigned_notice_sent',
            'Aviso al paciente que no hay operadores disponibles',
            $chat,
            null,
            ['meta' => ['message_id' => $sent->id]],
        );

        return true;
    }

    /**
     * Envía un texto del sistema al paciente por el canal del chat (Webchat o WhatsApp).
     * Devuelve el mensaje enviado, o null si no se pudo enviar (se deja registrado en el log).
     */
    private function sendSystemText(Chat $chat, string $body, string $failureLog): ?Message
    {
        $chat->loadMissing('contact');

        try {
            if ($chat->channel === 'webchat') {
                return app(\App\Http\Controllers\WhatsAppController::class)->sendWebchatSystemMessage($chat, $body);
            }

            return $this->sendWhatsAppText($chat, $body, 'user', 'bot', 'text');
        } catch (\Throwable $e) {
            Log::warning($failureLog, [
                'chat_id' => $chat->id,
                'channel' => $chat->channel,
                'error' => $e->getMessage(),
            ]);

            return null;
        }
    }

    private function archiveUnassignedChat(Chat $chat): bool
    {
        $flow = $this->getDefaultFlow($chat->channel ?? 'whatsapp');
        if (! $flow?->start_node_id) {
            $flow = null;
        }

        $claimed = Chat::query()
            ->whereKey($chat->id)
            ->where('status', Chat::STATUS_OPEN)
            ->where('attention_status', Chat::ATTENTION_PENDING_ASSIGNMENT)
            ->whereNull('operator_id')
            ->update(['updated_at' => now()]);

        if ($claimed !== 1) {
            return false;
        }

        $chat->refresh();
        if ($flow) {
            $this->resetChatToStartFromFlow($chat, $flow, 'unassigned_inactivity_timeout');
        } else {
            $chat->bot_enabled = false;
        }
        $chat->last_operator_message_at = null;
        $chat->operator_id = null;
        $chat->assigned_at = null;
        $chat->status = Chat::STATUS_CLOSED;
        $chat->attention_status = Chat::ATTENTION_ARCHIVED;
        $chat->closed_at = now();
        $chat->closed_by = Chat::CLOSED_BY_SYSTEM;
        $chat->closed_by_user_id = null;
        $chat->save();

        $message = trim($this->inactivityTimeoutMessage());
        $sentMessage = $message !== ''
            ? $this->sendSystemText($chat, $message, 'No se pudo enviar el mensaje de inactividad al archivar un chat sin asignar.')
            : null;

        $this->auditService->recordChatAction(
            'unassigned_inactivity_archived',
            'Archivo el chat sin asignar por falta de respuesta del paciente',
            $chat,
            null,
            [
                'before' => ['status' => Chat::STATUS_OPEN, 'attention_status' => Chat::ATTENTION_PENDING_ASSIGNMENT],
                'after' => ['status' => Chat::STATUS_CLOSED, 'attention_status' => Chat::ATTENTION_ARCHIVED],
                'meta' => [
                    'reason' => 'unassigned_inactivity_timeout',
                    'closed_by' => Chat::CLOSED_BY_SYSTEM,
                    'timeout_message_id' => $sentMessage?->id,
                    'timeout_minutes' => $this->inactivityTimeoutMinutes(),
                ],
            ],
        );
        $this->publishArchivedChatStatus($chat);

        return true;
    }

    public function resetChatToStartFromFlow(Chat $chat, BotFlow $flow, ?string $reason = null): void
    {
        if (!$flow->start_node_id) {
            return;
        }

        $state = $this->getState($chat);
        $vars = is_array($state['vars'] ?? null) ? $state['vars'] : [];
        $varsByDate = is_array($state['vars_by_date'] ?? null) ? $state['vars_by_date'] : [];

        $chat->bot_flow_id = $flow->id;
        $chat->bot_node_id = $flow->start_node_id;
        $chat->bot_state = [
            'vars' => $vars,
            'vars_by_date' => $varsByDate,
        ];
        $chat->bot_step = null;
        $chat->bot_enabled = true;
        $chat->save();

        Log::info("Chat {$chat->id} reset to start_node_id={$flow->start_node_id}. reason={$reason}");
    }

    private function getState(Chat $chat): array
    {
        return is_array($chat->bot_state) ? $chat->bot_state : [];
    }

    private function sendWhatsAppText(
        Chat $chat,
        string $messageBody,
        string $sender = 'user',
        string $senderSubtype = 'bot',
        ?string $botNodeType = null,
        ?array $interactiveOptions = null
    ): Message {
        $contact = $chat->contact;

        if (!$contact || !$contact->whatsapp_id) {
            throw new \RuntimeException('Contacto sin whatsapp_id');
        }

        $accessToken = $this->whatsappAccessToken();
        $url = 'https://graph.facebook.com/v22.0/' . $this->whatsappPhoneId() . '/messages';
        $phoneNumber = $this->formatPhoneNumber($contact->whatsapp_id);

        $data = [
            'messaging_product' => 'whatsapp',
            'to' => $phoneNumber,
            'text' => ['body' => $messageBody],
        ];

        $response = Http::withToken($accessToken)->post($url, $data);

        if ($response->failed()) {
            Log::error('API Error (sendWhatsAppText inactivity): ' . $response->body());
            throw new \RuntimeException('Error enviando mensaje de inactividad a WhatsApp');
        }

        $message = Message::create([
            'chat_id' => $chat->id,
            'sender' => $sender,
            'sender_subtype' => $sender === 'contact' ? 'contact' : $senderSubtype,
            'bot_node_type' => $botNodeType,
            'interactive_options' => $interactiveOptions,
            'message_type' => 'text',
            'body' => $messageBody,
            'status' => 'sent',
            'whatsapp_message_id' => $response->json()['messages'][0]['id'] ?? null,
        ]);

        try {
            $host = config('mqtt.host');
            if (! $host) {
                throw new \RuntimeException('MQTT host not configured.');
            }

            $mqtt = new MqttClient((string) $host, 1883, 'laravel_send_inactivity_' . uniqid());
            $mqtt->connect((new ConnectionSettings())->setConnectTimeout(1)->setSocketTimeout(1));

            $mqtt->publish('sidebar/chat', json_encode([
                'chat_id' => $chat->id,
                'name' => $contact->name ?? 'Desconocido',
                'lastMessage' => $messageBody,
                'timestamp' => $message->created_at->toIso8601String(),
            ]), 0);

            $mqtt->publish("chat/{$chat->id}", json_encode([
                'chat_id' => $chat->id,
                'message_id' => $message->id,
                'sender' => $message->sender,
                'sender_subtype' => $message->sender_subtype,
                'bot_node_type' => $message->bot_node_type,
                'interactive_options' => $message->interactive_options,
                'body' => $message->body,
                'message_type' => $message->message_type,
                'media_url' => null,
                'media_name' => null,
                'timestamp' => $message->created_at->toIso8601String(),
            ]), 0);

            $mqtt->disconnect();
        } catch (\Throwable $e) {
            Log::error('MQTT Error (sendWhatsAppText inactivity): ' . $e->getMessage());
        }

        return $message;
    }

    private function runtimeSetting(string $key, ?string $fallback = null): ?string
    {
        if ($this->runtimeSettingsCache === null) {
            $this->runtimeSettingsCache = [];

            try {
                if (Schema::hasTable('system_settings')) {
                    $this->runtimeSettingsCache = SystemSetting::query()
                        ->whereIn('key', [
                            'integrations.whatsapp.token',
                            'integrations.whatsapp.phone_number_id',
                            'integrations.whatsapp.webhook_verify_token',
                            'bot.inactivity_timeout_minutes',
                            'bot.inactivity_timeout_message',
                            self::SETTING_NOTICE_MINUTES,
                            self::SETTING_NOTICE_MESSAGE,
                        ])
                        ->pluck('value', 'key')
                        ->toArray();
                }
            } catch (\Throwable $e) {
                $this->runtimeSettingsCache = [];
            }
        }

        $value = $this->runtimeSettingsCache[$key] ?? null;
        if (is_string($value) && trim($value) !== '') {
            return $value;
        }

        return $fallback;
    }

    private function whatsappAccessToken(): string
    {
        return (string) $this->runtimeSetting('integrations.whatsapp.token', config('whatsapp.access_token'));
    }

    private function whatsappPhoneId(): string
    {
        return (string) $this->runtimeSetting('integrations.whatsapp.phone_number_id', config('whatsapp.phone_id'));
    }

    private function formatPhoneNumber(string $whatsappId): string
    {
        $digits = preg_replace('/\D+/', '', $whatsappId) ?? '';

        if (str_starts_with($digits, '54911')) {
            $digits = '5411' . substr($digits, 5);
        } elseif (str_starts_with($digits, '549')) {
            $digits = '54' . substr($digits, 3);
        }

        return $digits;
    }
}
