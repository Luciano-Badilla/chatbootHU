<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Broker MQTT
    |--------------------------------------------------------------------------
    |
    | Host del broker Mosquitto que usa el backend para avisar cambios a los
    | paneles en tiempo real. Se toma MQTT_HOST y, si no está definido,
    | VITE_MOSQUITTO_HOST (la variable que ya usa el frontend).
    |
    */

    'host' => env('MQTT_HOST') ?: env('VITE_MOSQUITTO_HOST'),

    /*
    | Puerto y tiempos de espera (segundos) al publicar. Son cortos a propósito:
    | los avisos en tiempo real nunca deben demorar la respuesta al usuario si
    | el broker está caído.
    */

    'port' => 1883,

    'connect_timeout' => 1,

    'socket_timeout' => 1,

];
