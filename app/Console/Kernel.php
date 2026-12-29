<?php

namespace App\Console;

use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Console\Kernel as ConsoleKernel;

class Kernel extends ConsoleKernel
{
    /**
     * Define the application's command schedule.
     */
    protected function schedule(Schedule $schedule): void
    {
        $schedule->command('bot:expire-inactive-chats')
            ->everyMinute()
            ->withoutOverlapping();

        $schedule->command('bot:recover-unanswered-chats')
            ->everyMinute()
            ->withoutOverlapping();

        $schedule->command('campaigns:dispatch')
            ->everyMinute()
            ->withoutOverlapping();

        $schedule->command('operators:release-disconnected-chats')
            ->everyMinute()
            ->withoutOverlapping();
        $schedule->command('storage:apply-retention')
            ->dailyAt('03:00')
            ->withoutOverlapping();

        $schedule->command('holidays:sync')
            ->dailyAt('03:30')
            ->withoutOverlapping();
    }

    /**
     * Register the commands for the application.
     */
    protected function commands(): void
    {
        $this->load(__DIR__.'/Commands');

        require base_path('routes/console.php');
    }
}
