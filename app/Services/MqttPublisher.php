<?php

namespace App\Services;

use Illuminate\Support\Facades\Log;
use PhpMqtt\Client\ConnectionSettings;
use PhpMqtt\Client\MqttClient;

/**
 * Publicador único de avisos en tiempo real por MQTT (Mosquitto).
 *
 * Abre una conexión corta, publica uno o varios mensajes (QoS 0) y desconecta.
 * Host, puerto y tiempos de espera salen de config('mqtt.*'). Nunca lanza
 * excepciones: si el broker no está configurado o falla, lo registra como
 * advertencia y devuelve false, porque un aviso en tiempo real no debe romper
 * ni demorar la operación que lo originó.
 */
class MqttPublisher
{
    private bool $missingHostLogged = false;

    /**
     * Publica un mensaje.
     *
     * @param  string|array|\Closure  $payload  Un texto ya codificado, un arreglo (se codifica
     *                                          con json_encode() sin opciones) o una función que
     *                                          lo devuelve: así armar el contenido queda dentro
     *                                          del mismo resguardo de errores que la publicación.
     * @param  string  $context  Nombre corto para el log si falla (ej. "operator status").
     * @param  array  $logContext  Datos extra para el log si falla (ej. ['chat_id' => 1]).
     */
    public function publish(string $topic, string|array|\Closure $payload, string $context, array $logContext = []): bool
    {
        return $this->publishMany(fn () => [[$topic, $payload instanceof \Closure ? $payload() : $payload]], $context, $logContext);
    }

    /**
     * Publica varios mensajes en una sola conexión, en orden.
     *
     * @param  array<int, array{0: string, 1: string|array}>|\Closure  $messages  Pares [tópico, contenido],
     *                                                                          o una función que los devuelve.
     */
    public function publishMany(array|\Closure $messages, string $context, array $logContext = []): bool
    {
        $host = (string) config('mqtt.host');

        if ($host === '') {
            if (! $this->missingHostLogged) {
                $this->missingHostLogged = true;
                Log::warning("MQTT: host no configurado, no se publica ({$context}).", $logContext);
            }

            return false;
        }

        try {
            $encoded = [];
            foreach (($messages instanceof \Closure ? $messages() : $messages) as [$topic, $payload]) {
                $encoded[] = [$topic, is_array($payload) ? json_encode($payload) : $payload];
            }

            $this->send($host, $encoded);

            return true;
        } catch (\Throwable $e) {
            Log::warning("MQTT Error ({$context}): ".$e->getMessage(), $logContext);

            return false;
        }
    }

    /**
     * Conecta, publica y desconecta. Separado para poder simularlo en pruebas.
     *
     * @param  array<int, array{0: string, 1: string}>  $messages
     */
    protected function send(string $host, array $messages): void
    {
        $mqtt = new MqttClient($host, (int) config('mqtt.port'), 'laravel_publisher_'.uniqid());
        $mqtt->connect(
            (new ConnectionSettings())
                ->setConnectTimeout((int) config('mqtt.connect_timeout'))
                ->setSocketTimeout((int) config('mqtt.socket_timeout'))
        );

        foreach ($messages as [$topic, $payload]) {
            $mqtt->publish($topic, $payload, 0);
        }

        $mqtt->disconnect();
    }
}
