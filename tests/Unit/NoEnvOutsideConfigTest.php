<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;

/**
 * Candado: env() solo puede usarse dentro de config/.
 *
 * Con `php artisan config:cache` Laravel deja de leer el .env y env() devuelve null fuera de
 * config/. Todo el código de la aplicación tiene que leer con config('archivo.clave').
 *
 * Es una prueba de archivos: no arranca la aplicación ni toca la base.
 */
class NoEnvOutsideConfigTest extends TestCase
{
    /** Carpetas donde env() está prohibido. */
    private const FORBIDDEN_DIRECTORIES = ['app', 'routes', 'bootstrap', 'database', 'resources/views'];

    public function test_no_env_calls_outside_config(): void
    {
        $root = dirname(__DIR__, 2);
        $found = [];

        foreach (self::FORBIDDEN_DIRECTORIES as $directory) {
            $path = $root.'/'.$directory;
            if (! is_dir($path)) {
                continue;
            }

            $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($path, RecursiveDirectoryIterator::SKIP_DOTS));
            foreach ($files as $file) {
                if ($file->getExtension() !== 'php' || str_contains($file->getPathname(), '/bootstrap/cache/')) {
                    continue;
                }

                foreach (self::findEnvCalls((string) file_get_contents($file->getPathname())) as $line) {
                    $found[] = substr($file->getPathname(), strlen($root) + 1).':'.$line;
                }
            }
        }

        $this->assertSame(
            [],
            $found,
            "env() fuera de config/ (usar config('...')):\n".implode("\n", $found)
        );
    }

    /**
     * Líneas donde el código llama a la función env(), ignorando comentarios, cadenas y
     * métodos o constantes que se llamen igual (por ejemplo $x->env() o Foo::env()).
     *
     * @return list<int>
     */
    public static function findEnvCalls(string $code): array
    {
        $tokens = token_get_all($code);
        $lines = [];

        foreach ($tokens as $index => $token) {
            if (! is_array($token) || $token[0] !== T_STRING || strtolower($token[1]) !== 'env') {
                continue;
            }

            $next = self::neighbour($tokens, $index, 1);
            $previous = self::neighbour($tokens, $index, -1);

            $isCall = $next === '(';
            $isMethodOrDefinition = in_array($previous, ['->', '?->', '::', 'function'], true);

            if ($isCall && ! $isMethodOrDefinition) {
                $lines[] = $token[2];
            }
        }

        return $lines;
    }

    /** Texto del token vecino (sin espacios ni comentarios). */
    private static function neighbour(array $tokens, int $index, int $step): ?string
    {
        for ($i = $index + $step; isset($tokens[$i]); $i += $step) {
            $token = $tokens[$i];

            if (is_array($token) && in_array($token[0], [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT], true)) {
                continue;
            }

            return is_array($token) ? $token[1] : $token;
        }

        return null;
    }
}
