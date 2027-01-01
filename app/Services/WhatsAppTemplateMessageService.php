<?php

namespace App\Services;

use App\Models\WhatsAppTemplate;
use Illuminate\Http\Client\Response;

class WhatsAppTemplateMessageService
{
    public function __construct(private readonly WhatsAppCloudClient $client) {}

    public function send(WhatsAppTemplate $template, string $phone, array $variables): Response
    {
        if ($this->client->accessToken() === '' || $this->client->phoneId() === '') {
            throw new \RuntimeException('La integracion de WhatsApp no tiene token o Phone number ID configurado.');
        }

        $payload = [
            'messaging_product' => 'whatsapp',
            'recipient_type' => 'individual',
            'to' => $phone,
            'type' => 'template',
            'template' => [
                'name' => $template->name,
                'language' => [
                    'code' => $template->language,
                ],
            ],
        ];

        $parameters = collect($template->variable_keys ?? [])
            ->map(fn (string $key) => [
                'type' => 'text',
                'text' => (string) ($variables[$key] ?? ''),
            ])
            ->values()
            ->all();

        if ($parameters !== []) {
            $payload['template']['components'] = [[
                'type' => 'body',
                'parameters' => $parameters,
            ]];
        }

        return $this->client->sendMessage($payload);
    }
}
