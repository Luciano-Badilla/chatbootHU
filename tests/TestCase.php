<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Http;

abstract class TestCase extends BaseTestCase
{
    use CreatesApplication;

    protected function setUp(): void
    {
        parent::setUp();

        // Ninguna prueba puede llegar a WhatsApp, Alephoo ni a otro servicio real:
        // cada llamada HTTP tiene que estar simulada con Http::fake().
        Http::preventStrayRequests();
    }
}
