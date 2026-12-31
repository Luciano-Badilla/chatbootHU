<?php

namespace Tests;

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Application;
use RuntimeException;

trait CreatesApplication
{
    /**
     * Creates the application.
     */
    public function createApplication(): Application
    {
        $app = require __DIR__.'/../bootstrap/app.php';

        $app->make(Kernel::class)->bootstrap();

        // Se verifica ANTES de que las pruebas preparen la base (RefreshDatabase migra desde cero).
        $this->abortIfNotTestEnvironment($app);

        return $app;
    }

    /**
     * Guardia de producción: si la aplicación apunta a una base que no es de pruebas,
     * se aborta antes de tocar nada. HUni Chat corre en producción en este servidor.
     */
    private function abortIfNotTestEnvironment(Application $app): void
    {
        $config = $app['config'];
        $connection = (string) $config->get('database.default');
        $driver = (string) $config->get("database.connections.{$connection}.driver");
        $database = (string) $config->get("database.connections.{$connection}.database");

        $isMemory = $driver === 'sqlite' && $database === ':memory:';
        $isTestDatabase = str_ends_with($database, '_test');

        if ($app->environment('testing') && ($isMemory || $isTestDatabase)) {
            return;
        }

        throw new RuntimeException(
            'Prueba abortada por seguridad: la base configurada ('.$driver.') no es de pruebas. '
            .'Usar sqlite en memoria o una base cuyo nombre termine en "_test". No se tocó ninguna base.'
        );
    }
}
