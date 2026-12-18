<?php

// Respalda y borra las notificaciones push atrasadas de la cola "default".
// Sin --apply solo informa. No toca otros jobs ni otras tablas.

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use Illuminate\Support\Facades\DB;

$apply = in_array('--apply', $argv, true);
$pushJobs = ['App\\Jobs\\SendWebPushNotification', 'App\\Jobs\\SendChatEventWebPushNotification'];
$limit = time() - 300; // los de los últimos 5 minutos se entregan normalmente
$maxId = (int) DB::table('jobs')->where('queue', 'default')->where('created_at', '<', $limit)->max('id');

$file = null;
if ($apply) {
    $path = dirname(__DIR__, 2).'/jobs-default-respaldo-'.date('Ymd-His').'.jsonl.gz';
    $file = gzopen($path, 'wb') ?: exit("No se pudo crear el respaldo, no se borró nada.\n");
    chmod($path, 0600);
}

$found = $deleted = $last = 0;
while (true) {
    $rows = DB::table('jobs')->where('queue', 'default')->whereNull('reserved_at')
        ->where('id', '>', $last)->where('id', '<=', $maxId)->orderBy('id')->limit(1000)->get();
    if ($rows->isEmpty()) {
        break;
    }
    $last = $rows->last()->id;

    $ids = [];
    foreach ($rows as $row) {
        if (! in_array(json_decode($row->payload, true)['displayName'] ?? '', $pushJobs, true)) {
            continue;
        }
        $line = json_encode($row)."\n";
        if ($file && gzwrite($file, $line) !== strlen($line)) {
            exit("Falló la escritura del respaldo, se detiene.\n");
        }
        $ids[] = $row->id;
    }
    $found += count($ids);
    if ($file && $ids) {
        if (! fflush($file)) { exit("No se pudo guardar el respaldo, se detiene.\n"); }
        $deleted += DB::table('jobs')->whereIn('id', $ids)->delete();
    }
}

if ($file) {
    gzclose($file);
    echo "Respaldo: {$path}\n";
}
echo "Push atrasados: {$found}. Borrados: {$deleted}.\n";
