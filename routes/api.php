<?php

use App\Http\Controllers\AgendaContactController;
use App\Http\Controllers\AuditController;
use App\Http\Controllers\BotFlowController;
use App\Http\Controllers\CampaignController;
use App\Http\Controllers\HolidayController;
use App\Http\Controllers\ChatController;
use App\Http\Controllers\ChatMediaController;
use App\Http\Controllers\LocationController;
use App\Http\Controllers\OperatorControlController;
use App\Http\Controllers\QuickReplyController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\StorageFileController;
use App\Http\Controllers\WhatsAppController;
use App\Http\Controllers\WhatsAppTemplateController;
use App\Http\Controllers\WebPushSubscriptionController;
use App\Http\Controllers\WebchatController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group. Make something great!
|
*/

Route::get('/webhook', [WhatsAppController::class, 'verify']);
Route::post('/webhook', [WhatsAppController::class, 'receiveMessage']);

Route::post('/webchat/session', [WebchatController::class, 'session']);
Route::post('/webchat/status', [WebchatController::class, 'status']);
Route::post('/webchat/referral-entry', [WebchatController::class, 'referralEntry'])->middleware('throttle:webchat-presence');
Route::post('/webchat/presence', [WebchatController::class, 'presence'])->middleware('throttle:webchat-presence');
Route::post('/webchat/start', [WebchatController::class, 'start']);
Route::post('/webchat/reprogram', [WebchatController::class, 'reprogram'])->middleware('throttle:webchat-presence');
Route::post('/webchat/restart', [WebchatController::class, 'restart']);
Route::post('/webchat/messages', [WebchatController::class, 'messages']);
Route::post('/webchat/send', [WebchatController::class, 'send']);
Route::post('/webchat/send-media', [WebchatController::class, 'sendMedia']);
Route::post('/webchat/send-contact', [WebchatController::class, 'sendContact']);
Route::post('/webchat/send-location', [WebchatController::class, 'sendLocation']);
Route::post('/webchat/delivery', [WebchatController::class, 'markDelivered']);
Route::post('/webchat/read', [WebchatController::class, 'markRead']);
Route::post('/webchat/push-subscription', [WebPushSubscriptionController::class, 'subscribeWebchat'])->middleware('throttle:webchat-push-write');
Route::delete('/webchat/push-subscription', [WebPushSubscriptionController::class, 'unsubscribeWebchat'])->middleware('throttle:webchat-push-write');
Route::post('/webchat/push-subscription/status', [WebPushSubscriptionController::class, 'webchatStatus'])->middleware('throttle:webchat-push-status');
Route::get('/push/vapid-public-key', [WebPushSubscriptionController::class, 'publicKey'])->middleware('throttle:public-push-key');
Route::get('/webchat/location/search', [LocationController::class, 'webchatSearch']);

$sessionAuthenticated = [
    \App\Http\Middleware\EncryptCookies::class,
    \Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse::class,
    \Illuminate\Session\Middleware\StartSession::class,
    \App\Http\Middleware\Authenticate::class,
    \App\Http\Middleware\EnsureUserIsActive::class,
    \App\Http\Middleware\EnsurePasswordWasChanged::class,
];

Route::middleware($sessionAuthenticated)->group(function () {
    Route::post('/push/subscriptions', [WebPushSubscriptionController::class, 'subscribeOperator'])->middleware('throttle:operator-push-write');
    Route::delete('/push/subscriptions', [WebPushSubscriptionController::class, 'unsubscribeOperator'])->middleware('throttle:operator-push-write');
    Route::post('/push/subscriptions/status', [WebPushSubscriptionController::class, 'operatorStatus'])->middleware('throttle:operator-push-status');
    Route::post('/message/markAsRead/{chatId}', [ChatController::class, 'markAsReadMessages']);
    Route::get('/chat/messages/{chatId}', [ChatController::class, 'getMessages']);
    Route::get('/chats/list', [ChatController::class, 'listForPanel']);
    Route::get('/chat-panel/operators', [ChatController::class, 'operatorsForPanel'])->middleware('permission:can_view_all_chats');
    Route::get('/chats/snapshot', [ChatController::class, 'snapshot']);
    Route::post('/chats/{chat}/open', [ChatController::class, 'open']);
    Route::post('/chats/whatsapp', [ChatController::class, 'openWhatsAppChat'])->middleware('permission:can_manage_campaigns');
    Route::post('/message/send', [WhatsAppController::class, 'sendMessage']);
    Route::post('/message/send-media', [WhatsAppController::class, 'sendMedia']);
    Route::post('/message/send-contact', [WhatsAppController::class, 'sendContact']);
    Route::post('/message/send-location', [WhatsAppController::class, 'sendLocation']);
    Route::post('/message/send-template', [WhatsAppController::class, 'sendTemplate'])->middleware('permission:can_manage_campaigns');
    Route::get('/location/search', [LocationController::class, 'search']);
    Route::get('/location/reverse', [LocationController::class, 'reverse']);
    Route::post('/chats/{chat}/bot', [WhatsAppController::class, 'updateBotStatus'])->middleware('permission:can_toggle_bot');
    Route::post('/chats/{chat}/bot/reset', [WhatsAppController::class, 'resetBotFlow'])->middleware('permission:can_toggle_bot');
    Route::post('/chats/{chat}/operator', [ChatController::class, 'updateOperator'])->middleware('permission:can_assign_chats');
    Route::post('/chats/{chat}/finish-operator-attention', [ChatController::class, 'finishOperatorAttention'])->middleware('permission:can_assign_chats');
    Route::post('/operators/me/availability', [OperatorControlController::class, 'updateMyAvailability']);
    Route::post('/operators/me/current-chat', [OperatorControlController::class, 'updateMyCurrentChat']);
    Route::post('/operators/me/heartbeat', [OperatorControlController::class, 'heartbeat']);
    Route::get('/chats/{chat}/media', [ChatMediaController::class, 'index']);
    Route::get('/agenda/contacts', [AgendaContactController::class, 'apiIndex']);
    Route::post('/agenda/contacts', [AgendaContactController::class, 'store']);
    Route::put('/agenda/contacts/{agendaContact}', [AgendaContactController::class, 'update']);
    Route::delete('/agenda/contacts/{agendaContact}', [AgendaContactController::class, 'destroy']);
    Route::post('/agenda/contacts/{id}/restore', [AgendaContactController::class, 'restore']);
    Route::delete('/agenda/contacts/{id}/force', [AgendaContactController::class, 'forceDestroy']);
    Route::get('/quick-replies', [QuickReplyController::class, 'apiIndex']);
    Route::post('/quick-replies', [QuickReplyController::class, 'store']);
    Route::put('/quick-replies/{quickReply}', [QuickReplyController::class, 'update']);
    Route::delete('/quick-replies/{quickReply}', [QuickReplyController::class, 'destroy']);

    Route::middleware('permission:can_manage_storage')->prefix('storage')->group(function () {
        Route::get('/summary', [StorageFileController::class, 'summary']);
        Route::get('/files', [StorageFileController::class, 'files']);
        Route::get('/files/{id}/thumbnail', [StorageFileController::class, 'thumbnail']);
        Route::get('/chats', [StorageFileController::class, 'chats']);
        Route::get('/files/trashable-ids', [StorageFileController::class, 'trashableIds']);
        Route::post('/files/trash', [StorageFileController::class, 'trashBatch']);
        Route::get('/duplicates', [StorageFileController::class, 'duplicates']);
        Route::get('/retention', [StorageFileController::class, 'retention']);
        Route::put('/retention', [StorageFileController::class, 'updateRetention']);
        Route::delete('/files/{storageFile}', [StorageFileController::class, 'destroy']);
        Route::post('/files/{id}/restore', [StorageFileController::class, 'restore']);
        Route::delete('/files/{id}/force', [StorageFileController::class, 'forceDestroy']);
        Route::post('/trash/empty', [StorageFileController::class, 'emptyTrash']);
    });

    Route::middleware('permission:can_manage_campaigns')->group(function () {
        Route::get('/campaigns', [CampaignController::class, 'apiIndex']);
        Route::post('/campaigns', [CampaignController::class, 'store']);
        Route::get('/campaigns/{campaign}', [CampaignController::class, 'show']);
        Route::put('/campaigns/{campaign}', [CampaignController::class, 'update']);
        Route::post('/campaigns/{campaign}/launch', [CampaignController::class, 'launch']);
        Route::post('/campaigns/{campaign}/pause', [CampaignController::class, 'pause']);
        Route::post('/campaigns/{campaign}/retry-failed', [CampaignController::class, 'retryFailed']);
        Route::get('/campaign-templates', [WhatsAppTemplateController::class, 'apiIndex']);
        Route::post('/campaign-templates/sync', [WhatsAppTemplateController::class, 'sync']);
    });

    Route::middleware('permission:can_view_audit')->group(function () {
        Route::get('/audit/logs', [AuditController::class, 'logs']);
        Route::get('/audit/logs/tail', [AuditController::class, 'applicationLogs']);
    });

    Route::middleware('permission:can_view_chat_audit')->group(function () {
        Route::get('/chats/{chat}/audit', [AuditController::class, 'chatLogs']);
    });

    Route::post('/chats/{chat}/reassign', [OperatorControlController::class, 'reassignChat'])->middleware('permission:can_assign_chats');

    Route::middleware('permission:can_administer_chats')->group(function () {
        Route::post('/chats/{chat}/archive', [ChatController::class, 'archiveByAdmin']);
        Route::post('/chats/{chat}/reopen', [ChatController::class, 'reopenByAdmin']);
    });

    Route::put('/operators/{user}/availability', [OperatorControlController::class, 'updateAvailability'])->middleware('permission:can_view_all_chats');
    Route::post('/operators/chats/{chat}/reassign', [OperatorControlController::class, 'reassignChat'])->middleware('permission:can_view_all_chats');
    Route::get('/operator-control/snapshot', [OperatorControlController::class, 'snapshot'])->middleware('permission:can_assign_chats');
    Route::get('/operator-control/operators/{user}/timeline', [OperatorControlController::class, 'timeline'])->middleware('permission:can_view_all_chats');
    Route::get('/operator-control/operators/{user}/metrics', [OperatorControlController::class, 'rangeMetrics'])->middleware('permission:can_view_all_chats');

    Route::middleware('permission:can_manage_settings')->group(function () {
        Route::get('/settings/export', [SettingsController::class, 'exportConfiguration']);
        Route::post('/settings/import', [SettingsController::class, 'importConfiguration']);
        Route::post('/settings/general', [SettingsController::class, 'saveGeneral']);
        Route::post('/settings/integrations', [SettingsController::class, 'saveIntegrations']);
        Route::post('/settings/integrations/alephoo/test', [SettingsController::class, 'testAlephoo']);
        Route::post('/settings/integrations/test', [SettingsController::class, 'testAlephoo']);
        Route::post('/settings/bot', [SettingsController::class, 'saveBot']);
        Route::post('/settings/whatsapp-flow', [SettingsController::class, 'saveWhatsAppFlow']);
        Route::post('/settings/webchat', [SettingsController::class, 'saveWebchat']);
        Route::get('/settings/holidays', [HolidayController::class, 'index']);
        Route::post('/settings/holidays', [HolidayController::class, 'store']);
        Route::post('/settings/holidays/import', [HolidayController::class, 'import']);
        Route::delete('/settings/holidays/{holiday}', [HolidayController::class, 'destroy']);
    });

    Route::middleware('permission:can_manage_users')->group(function () {
        Route::post('/settings/users', [SettingsController::class, 'storeUser']);
        Route::put('/settings/users/{user}', [SettingsController::class, 'updateUser']);
        Route::put('/settings/users/{user}/specialties', [SettingsController::class, 'updateUserSpecialties']);
        Route::put('/settings/users/{user}/role', [SettingsController::class, 'updateUserRole']);
        Route::put('/settings/users/{user}/status', [SettingsController::class, 'updateUserStatus']);
        Route::put('/settings/users/{user}/password', [SettingsController::class, 'resetUserPassword']);
    });

    Route::middleware('permission:can_view_flows')->group(function () {
        Route::get('/bot/flows', [BotFlowController::class, 'apiIndex']);
        Route::get('/bot/trash', [BotFlowController::class, 'trash']);
        Route::get('/bot/specialties', [WhatsAppController::class, 'specialtiesCatalog']);
        Route::get('/bot/flows/{flow}/nodes', [BotFlowController::class, 'nodes']);
    });

    Route::middleware('permission:can_manage_flows')->group(function () {
        Route::post('/bot/flows', [BotFlowController::class, 'store']);
        Route::put('/bot/flows/{flow}', [BotFlowController::class, 'updateFlow']);
        Route::delete('/bot/flows/{flow}', [BotFlowController::class, 'destroyFlow']);
        Route::post('/bot/flows/{flowId}/restore', [BotFlowController::class, 'restoreFlow']);
        Route::post('/bot/flows/{flow}/make-default', [BotFlowController::class, 'makeDefault']);
        Route::put('/bot/flows/{flow}/start-node', [BotFlowController::class, 'setStartNode']);
        Route::post('/bot/media', [BotFlowController::class, 'uploadMedia']);
        Route::post('/bot/flows/{flow}/nodes', [BotFlowController::class, 'storeNode']);
        Route::put('/bot/nodes/{node}', [BotFlowController::class, 'updateNode']);
        Route::delete('/bot/nodes/{node}', [BotFlowController::class, 'destroyNode']);
        Route::post('/bot/nodes/{nodeId}/restore', [BotFlowController::class, 'restoreNode']);
    });
});

Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
    return $request->user();
});
