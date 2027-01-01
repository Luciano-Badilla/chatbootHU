<?php

namespace App\Services;

use App\Models\SystemSetting;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;

/**
 * Cliente único de la API de WhatsApp (Graph API de Meta).
 *
 * Resuelve en un solo lugar el token, el phone id, el WABA id y la versión.
 * Lo guardado desde Configuración (system_settings) tiene prioridad y
 * config('whatsapp.*') queda como respaldo. Los valores se leen en cada
 * llamada (sin caché) para que un worker de larga vida tome los cambios.
 *
 * Devuelve la respuesta de Laravel (Illuminate\Http\Client\Response) sin
 * interpretarla: cada llamador decide qué hacer con un error.
 */
class WhatsAppCloudClient
{
    private const GRAPH_HOST = 'https://graph.facebook.com';

    public function accessToken(): string
    {
        return $this->setting('integrations.whatsapp.token', (string) config('whatsapp.access_token'));
    }

    public function phoneId(): string
    {
        return $this->setting('integrations.whatsapp.phone_number_id', (string) config('whatsapp.phone_id'));
    }

    public function wabaId(): string
    {
        return $this->setting('integrations.whatsapp.waba_id', (string) config('whatsapp.waba_id'));
    }

    public function graphVersion(): string
    {
        return trim($this->setting(
            'integrations.whatsapp.graph_version',
            (string) config('whatsapp.graph_version')
        ), '/');
    }

    /** URL completa de la Graph API para un recurso (ej. "{phoneId}/messages"). */
    public function url(string $path): string
    {
        return self::GRAPH_HOST.'/'.$this->graphVersion().'/'.ltrim($path, '/');
    }

    /** Envía un mensaje (texto, interactivo, plantilla, media, contacto…). */
    public function sendMessage(array $payload): Response
    {
        return $this->request()->post($this->url($this->phoneId().'/messages'), $payload);
    }

    /**
     * Sube un archivo a WhatsApp para obtener su media id.
     *
     * @param  resource|string  $contents  Recurso abierto o contenido del archivo.
     */
    public function uploadMedia($contents, string $filename, string $mimeType): Response
    {
        return $this->request()
            ->attach('file', $contents, $filename, ['Content-Type' => $mimeType])
            ->post($this->url($this->phoneId().'/media'), [
                'messaging_product' => 'whatsapp',
            ]);
    }

    /** Datos de un media recibido (incluye la URL temporal de descarga). */
    public function mediaInfo(string $mediaId): Response
    {
        return $this->request()->get($this->url($mediaId));
    }

    /** Descarga el archivo desde la URL temporal que devolvió mediaInfo(). Sin Accept JSON: es un archivo binario. */
    public function downloadMedia(string $mediaUrl): Response
    {
        return $this->request(null, false)->get($mediaUrl);
    }

    /** Una página de plantillas de la cuenta de WhatsApp Business. */
    public function templatesPage(?string $after = null): Response
    {
        return $this->request(30)->get(
            $this->url($this->wabaId().'/message_templates'),
            array_filter([
                'fields' => 'id,name,language,status,category,components',
                'limit' => 100,
                'after' => $after,
            ])
        );
    }

    private function request(?int $timeout = null, bool $acceptJson = true): PendingRequest
    {
        $request = Http::withToken($this->accessToken());
        if ($acceptJson) {
            $request = $request->acceptJson();
        }

        return $timeout !== null ? $request->timeout($timeout) : $request;
    }

    private function setting(string $key, string $fallback): string
    {
        if (! Schema::hasTable('system_settings')) {
            return $fallback;
        }

        $value = SystemSetting::query()->where('key', $key)->value('value');

        return is_string($value) && trim($value) !== '' ? trim($value) : $fallback;
    }
}
