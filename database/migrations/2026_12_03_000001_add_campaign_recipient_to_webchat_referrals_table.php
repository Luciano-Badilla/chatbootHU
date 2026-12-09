<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('webchat_referrals', function (Blueprint $table) {
            // Envío de campaña cuyo botón "Nuevo turno" originó la invitación.
            $table->foreignId('campaign_recipient_id')->nullable()->after('source_message_id')
                ->constrained('campaign_recipients')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('webchat_referrals', function (Blueprint $table) {
            $table->dropConstrainedForeignId('campaign_recipient_id');
        });
    }
};
