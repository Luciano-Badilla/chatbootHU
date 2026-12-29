<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'mailgun' => [
        'domain' => env('MAILGUN_DOMAIN'),
        'secret' => env('MAILGUN_SECRET'),
        'endpoint' => env('MAILGUN_ENDPOINT', 'api.mailgun.net'),
        'scheme' => 'https',
    ],

    'postmark' => [
        'token' => env('POSTMARK_TOKEN'),
    ],

    'webpush' => [
        'public_key' => env('WEBPUSH_VAPID_PUBLIC_KEY'),
        'private_key' => env('WEBPUSH_VAPID_PRIVATE_KEY'),
        'subject' => env('WEBPUSH_VAPID_SUBJECT', 'mailto:admin@example.com'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    // API de personas del hospital (consulta por DNI). Valores de respaldo del .env:
    // lo guardado desde Configuración tiene prioridad.
    'hospital_person' => [
        'base_url' => env('HOSPITAL_PERSON_API_BASE', ''),
        'api_key' => env('HOSPITAL_PERSON_API_KEY', ''),
    ],

    'alephoo_v3' => [
        'base_url' => env('ALEPHOO_V3_BASE_URL', 'https://universitario.alephoo.com/api/v3'),
        'username' => env('ALEPHOO_V3_USERNAME'),
        'password' => env('ALEPHOO_V3_PASSWORD'),
        'timeout' => env('ALEPHOO_V3_TIMEOUT', 30),
        'timezone' => env('ALEPHOO_V3_TIMEZONE', 'America/Argentina/Buenos_Aires'),
        // Institución cuyos turnos se muestran en el bot (1 = Hospital Universitario). Vacío = sin filtrar.
        'institution_id' => env('ALEPHOO_V3_INSTITUTION_ID', '1'),
    ],

    'alephoo_cancel' => [
        'key' => env('ALEPHOO_CANCEL_KEY', env('TURNO_KEY')),
        'iv' => env('ALEPHOO_CANCEL_IV', env('TURNO_IV')),
    ],

    'turnos_configuration' => [
        'url' => env('TURNOS_CONFIGURATION_URL', 'https://turnos.hospital.uncu.edu.ar/api/configuration'),
        'token' => env('TURNOS_CONFIGURATION_TOKEN'),
        'timeout' => env('TURNOS_CONFIGURATION_TIMEOUT', 15),
    ],

    // Calendario público de feriados (Nager.Date, sin API key). Carga los feriados nacionales del país.
    'holidays' => [
        'base_url' => env('HOLIDAYS_API_BASE_URL', 'https://date.nager.at/api/v3'),
        'country_code' => env('HOLIDAYS_COUNTRY_CODE', 'AR'),
        'timeout' => env('HOLIDAYS_API_TIMEOUT', 10),
    ],

];
