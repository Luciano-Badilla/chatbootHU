<?php

return [

    /*
    |--------------------------------------------------------------------------
    | WhatsApp Cloud API
    |--------------------------------------------------------------------------
    |
    | Valores de respaldo tomados del .env. En la aplicación, lo guardado desde
    | Configuración (tabla de ajustes) tiene prioridad y estos valores se usan
    | solo cuando ese ajuste está vacío.
    |
    */

    'access_token' => env('WHATSAPP_ACCESS_TOKEN', ''),

    'phone_id' => env('WHATSAPP_PHONE_ID', ''),

    'waba_id' => env('WHATSAPP_WABA_ID', ''),

    'verify_token' => env('WHATSAPP_VERIFY_TOKEN', ''),

    'graph_version' => env('WHATSAPP_GRAPH_VERSION', 'v22.0'),

];
