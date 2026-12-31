<?php

namespace App\Http\Controllers;

use App\Models\BotFlow;
use App\Models\BotNode;
use App\Models\Role;
use App\Models\SystemSetting;
use App\Models\User;
use App\Services\AuditService;
use App\Services\BotInactivityService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class SettingsController extends Controller
{
    public function __construct(private readonly AuditService $auditService)
    {
    }

    public function index(Request $request)
    {
        $settings = SystemSetting::query()
            ->whereIn('key', [
                'general.timezone',
                'general.language',
                'chat_panel.default_channel_filter',
                'integrations.whatsapp.token',
                'integrations.whatsapp.waba_id',
                'integrations.whatsapp.phone_number_id',
                'integrations.whatsapp.webhook_verify_token',
                'whatsapp.default_flow_id',
                'integrations.alephoo.base_url',
                'integrations.alephoo.api_key',
                'integrations.alephoo.timeout',
                'integrations.alephoo.enabled_endpoints',
                'integrations.alephoo_v3.base_url',
                'integrations.alephoo_v3.username',
                'integrations.alephoo_v3.password',
                'integrations.alephoo_v3.timeout',
                'integrations.autogestion.base_url',
                'integrations.autogestion.token',
                'integrations.autogestion.timeout',
                'bot.inactivity_timeout_minutes',
                'bot.inactivity_timeout_message',
                BotInactivityService::SETTING_NOTICE_MINUTES,
                BotInactivityService::SETTING_NOTICE_MESSAGE,
                'operators.max_assigned_chats',
                'webchat.enabled', 'webchat.availability_mode', 'webchat.schedule_start', 'webchat.schedule_end', 'webchat.bot_available_outside_schedule', 'webchat.offline_message',
                'webchat.title', 'webchat.subtitle',
                'webchat.logo_url', 'webchat.default_flow_id',
                'webchat.flow_schedule', 'webchat.outside_schedule_flow_id', 'webchat.holiday_flow_id',
            ])
            ->pluck('value', 'key');
        $storedWhatsappToken = trim((string) ($settings['integrations.whatsapp.token'] ?? ''));
        $storedWhatsappWabaId = trim((string) ($settings['integrations.whatsapp.waba_id'] ?? ''));
        $storedWhatsappPhoneNumberId = trim((string) ($settings['integrations.whatsapp.phone_number_id'] ?? ''));
        $storedWhatsappVerifyToken = trim((string) ($settings['integrations.whatsapp.webhook_verify_token'] ?? ''));

        $activeFlows = BotFlow::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'is_default', 'channels']);

        $storedWhatsappFlowId = (string) ($settings['whatsapp.default_flow_id'] ?? '');
        $whatsappDefaultFlowId = $storedWhatsappFlowId === 'none'
            ? 'none'
            : ($activeFlows->first(fn (BotFlow $flow) => (int) $flow->id === (int) $storedWhatsappFlowId
                && in_array('whatsapp', $flow->channels ?? [], true))?->id
                ?? $activeFlows->first(fn (BotFlow $flow) => $flow->is_default && in_array('whatsapp', $flow->channels ?? [], true))?->id
                ?? $activeFlows->first(fn (BotFlow $flow) => in_array('whatsapp', $flow->channels ?? [], true))?->id);
        $fallbackWebchatFlowId = $activeFlows->first(fn (BotFlow $flow) => $flow->is_default && in_array('webchat', $flow->channels ?? [], true))?->id
            ?? $activeFlows->first(fn (BotFlow $flow) => in_array('webchat', $flow->channels ?? [], true))?->id;
        $webchatFlowSchedule = json_decode((string) ($settings['webchat.flow_schedule'] ?? ''), true);
        if (!is_array($webchatFlowSchedule)) {
            $legacyWebchatFlowId = filled($settings['webchat.default_flow_id'] ?? null)
                ? (int) $settings['webchat.default_flow_id']
                : $fallbackWebchatFlowId;
            $webchatFlowSchedule = array_fill_keys(
                ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
                $legacyWebchatFlowId,
            );
        } else {
            $webchatFlowSchedule = array_replace(
                array_fill_keys(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], null),
                array_intersect_key($webchatFlowSchedule, array_flip(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'])),
            );
        }
        $eligibleWebchatFlowIds = $activeFlows
            ->filter(fn (BotFlow $flow) => in_array('webchat', $flow->channels ?? [], true))
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->all();
        $outsideScheduleFlowId = filled($settings['webchat.outside_schedule_flow_id'] ?? null)
            && in_array((int) $settings['webchat.outside_schedule_flow_id'], $eligibleWebchatFlowIds, true)
            ? (int) $settings['webchat.outside_schedule_flow_id']
            : null;
        $holidayFlowId = filled($settings['webchat.holiday_flow_id'] ?? null)
            && in_array((int) $settings['webchat.holiday_flow_id'], $eligibleWebchatFlowIds, true)
            ? (int) $settings['webchat.holiday_flow_id']
            : null;
        foreach ($webchatFlowSchedule as $day => $flowId) {
            $webchatFlowSchedule[$day] = $flowId && in_array((int) $flowId, $eligibleWebchatFlowIds, true)
                ? (int) $flowId
                : $fallbackWebchatFlowId;
        }

        return Inertia::render('SettingsPanel', [
            'settings' => [
                'general' => [
                    'timezone' => $settings['general.timezone'] ?? 'America/Argentina/Buenos_Aires',
                    'language' => $settings['general.language'] ?? 'es',
                ],
                'chat_panel' => [
                    'default_channel_filter' => in_array($settings['chat_panel.default_channel_filter'] ?? 'all', ['all', 'whatsapp', 'webchat'], true)
                        ? ($settings['chat_panel.default_channel_filter'] ?? 'all')
                        : 'all',
                ],
                'integrations' => [
                    'whatsapp' => [
                        'token' => $settings['integrations.whatsapp.token'] ?? '',
                        'token_configured' => $storedWhatsappToken !== '' || trim((string) config('whatsapp.access_token')) !== '',
                        'waba_id' => $storedWhatsappWabaId !== '' ? $storedWhatsappWabaId : config('whatsapp.waba_id'),
                        'phone_number_id' => $storedWhatsappPhoneNumberId !== '' ? $storedWhatsappPhoneNumberId : config('whatsapp.phone_id'),
                        'webhook_verify_token' => $settings['integrations.whatsapp.webhook_verify_token'] ?? '',
                        'webhook_verify_token_configured' => $storedWhatsappVerifyToken !== '' || trim((string) config('whatsapp.verify_token')) !== '',
                    ],
                    'alephoo' => [
                        'base_url' => ($settings['integrations.alephoo.base_url'] ?? '') ?: (string) config('services.hospital_person.base_url'),
                        'api_key' => $settings['integrations.alephoo.api_key'] ?? '',
                        'timeout' => ($settings['integrations.alephoo.timeout'] ?? '') ?: '30',
                        'enabled_endpoints' => $settings['integrations.alephoo.enabled_endpoints'] ?? '',
                    ],
                    'alephoo_v3' => [
                        'base_url' => ($settings['integrations.alephoo_v3.base_url'] ?? '') ?: (string) config('services.alephoo_v3.base_url', ''),
                        'username' => $settings['integrations.alephoo_v3.username'] ?? '',
                        'password' => $settings['integrations.alephoo_v3.password'] ?? '',
                        'timeout' => ($settings['integrations.alephoo_v3.timeout'] ?? '') ?: (string) config('services.alephoo_v3.timeout', 30),
                    ],
                    'autogestion' => [
                        'base_url' => ($settings['integrations.autogestion.base_url'] ?? '') ?: (string) config('services.turnos_configuration.url', ''),
                        'token' => $settings['integrations.autogestion.token'] ?? '',
                        'timeout' => ($settings['integrations.autogestion.timeout'] ?? '') ?: (string) config('services.turnos_configuration.timeout', 15),
                    ],
                ],
                'bot' => [
                    'inactivity_timeout_minutes' => $settings['bot.inactivity_timeout_minutes'] ?? '1440',
                    'inactivity_timeout_message' => $settings['bot.inactivity_timeout_message']
                        ?? 'La conversacion se cerro por inactividad. Si queres continuar, escribinos nuevamente y retomamos desde el inicio.',
                    'no_operators_notice_minutes' => $settings[BotInactivityService::SETTING_NOTICE_MINUTES]
                        ?? BotInactivityService::DEFAULT_NOTICE_MINUTES,
                    'no_operators_message' => $settings[BotInactivityService::SETTING_NOTICE_MESSAGE]
                        ?? BotInactivityService::DEFAULT_NOTICE_MESSAGE,
                ],
                'operators' => [
                    'max_assigned_chats' => $settings['operators.max_assigned_chats'] ?? '5',
                ],
                'webchat' => [
                    'enabled' => ($settings['webchat.enabled'] ?? '1') === '1',
                    'availability_mode' => $settings['webchat.availability_mode'] ?? 'always',
                    'schedule_start' => $settings['webchat.schedule_start'] ?? '08:00',
                    'schedule_end' => $settings['webchat.schedule_end'] ?? '20:00',
                    'bot_available_outside_schedule' => ($settings['webchat.bot_available_outside_schedule'] ?? '0') === '1',
                    'offline_message' => $settings['webchat.offline_message'] ?? 'En este momento no estamos disponibles. Volvé a intentarlo dentro del horario de atención.',
                    'title' => $settings['webchat.title'] ?? 'Asistente virtual',
                    'subtitle' => $settings['webchat.subtitle'] ?? 'Hospital Universitario',
                    'logo_url' => $settings['webchat.logo_url'] ?? '',
                    'flow_schedule' => $webchatFlowSchedule,
                    'outside_schedule_flow_id' => $outsideScheduleFlowId,
                    'holiday_flow_id' => $holidayFlowId,
                ],
                'whatsapp' => ['default_flow_id' => $whatsappDefaultFlowId],
            ],
            'botFlows' => $activeFlows->map(fn (BotFlow $flow) => [
                'id' => $flow->id,
                'name' => $flow->name,
                'is_default' => (bool) $flow->is_default,
                'channels' => $flow->channels ?? [],
            ])->values(),
            'roles' => Role::query()
                ->orderBy('id')
                ->get(['id', 'name'])
                ->map(fn (Role $role) => [
                    'id' => $role->id,
                    'name' => $role->displayName(),
                ])
                ->values(),
            'users' => User::query()
                ->with('role')
                ->orderBy('name')
                ->get(['id', 'name', 'email', 'validated', 'requestsPassword', 'role_id', 'is_active', 'deactivated_at', 'created_at'])
                ->map(fn (User $user) => $this->userPayload($user))
                ->values(),
            'currentUserId' => $this->resolveCurrentUserId(request()),
            'timezoneOptions' => collect(\DateTimeZone::listIdentifiers())
                ->map(fn ($timezone) => [
                    'value' => $timezone,
                    'label' => str_replace('_', ' ', $timezone),
                ])
                ->values(),
        ]);
    }

    public function saveGeneral(Request $request)
    {
        $data = $request->validate([
            'timezone' => ['required', 'timezone'],
            'language' => ['required', 'in:es,en'],
            'default_chat_channel_filter' => ['sometimes', 'required', 'in:all,whatsapp,webchat'],
        ]);

        $data['default_chat_channel_filter'] ??= $this->settingValue('chat_panel.default_channel_filter', 'all');

        $before = [
            'timezone' => $this->settingValue('general.timezone', 'America/Argentina/Buenos_Aires'),
            'language' => $this->settingValue('general.language', 'es'),
            'default_chat_channel_filter' => $this->settingValue('chat_panel.default_channel_filter', 'all'),
        ];

        SystemSetting::updateOrCreate(
            ['key' => 'general.timezone'],
            ['value' => $data['timezone']],
        );

        SystemSetting::updateOrCreate(
            ['key' => 'general.language'],
            ['value' => $data['language']],
        );

        SystemSetting::updateOrCreate(
            ['key' => 'chat_panel.default_channel_filter'],
            ['value' => $data['default_chat_channel_filter']],
        );

        $after = [
            'timezone' => $data['timezone'],
            'language' => $data['language'],
            'default_chat_channel_filter' => $data['default_chat_channel_filter'],
        ];

        $this->auditService->recordSettingsChange('general', $before, $after, $request->user());

        return response()->json([
            'ok' => true,
            'settings' => [
                'general' => [
                    'timezone' => $data['timezone'],
                    'language' => $data['language'],
                ],
                'chat_panel' => [
                    'default_channel_filter' => $data['default_chat_channel_filter'],
                ],
            ],
        ]);
    }

    public function saveIntegrations(Request $request)
    {
        $data = $request->validate([
            'whatsapp.token' => ['nullable', 'string'],
            'whatsapp.waba_id' => ['nullable', 'regex:/^\d+$/', 'max:40'],
            'whatsapp.phone_number_id' => ['nullable', 'regex:/^\d+$/', 'max:40'],
            'whatsapp.webhook_verify_token' => ['nullable', 'string', 'max:255'],
            'alephoo.base_url' => ['nullable', 'url'],
            'alephoo.api_key' => ['nullable', 'string'],
            'alephoo.timeout' => ['required', 'integer', 'min:1', 'max:300'],
            'alephoo.enabled_endpoints' => ['nullable', 'string'],
            'alephoo_v3.base_url' => ['nullable', 'url'],
            'alephoo_v3.username' => ['nullable', 'string'],
            'alephoo_v3.password' => ['nullable', 'string'],
            'alephoo_v3.timeout' => ['required', 'integer', 'min:1', 'max:300'],
            'autogestion.base_url' => ['nullable', 'url'],
            'autogestion.token' => ['nullable', 'string'],
            'autogestion.timeout' => ['required', 'integer', 'min:1', 'max:300'],
        ]);

        $before = [
            'whatsapp' => [
                'token' => $this->settingValue('integrations.whatsapp.token', ''),
                'waba_id' => $this->settingValue('integrations.whatsapp.waba_id', ''),
                'phone_number_id' => $this->settingValue('integrations.whatsapp.phone_number_id', ''),
                'webhook_verify_token' => $this->settingValue('integrations.whatsapp.webhook_verify_token', ''),
            ],
            'alephoo' => [
                'base_url' => $this->settingValue('integrations.alephoo.base_url', ''),
                'api_key' => $this->settingValue('integrations.alephoo.api_key', ''),
                'timeout' => $this->settingValue('integrations.alephoo.timeout', '30'),
                'enabled_endpoints' => $this->settingValue('integrations.alephoo.enabled_endpoints', ''),
            ],
            'alephoo_v3' => [
                'base_url' => $this->settingValue('integrations.alephoo_v3.base_url', ''),
                'username' => $this->settingValue('integrations.alephoo_v3.username', ''),
                'password' => $this->settingValue('integrations.alephoo_v3.password', ''),
                'timeout' => $this->settingValue('integrations.alephoo_v3.timeout', '30'),
            ],
            'autogestion' => [
                'base_url' => $this->settingValue('integrations.autogestion.base_url', ''),
                'token' => $this->settingValue('integrations.autogestion.token', ''),
                'timeout' => $this->settingValue('integrations.autogestion.timeout', '15'),
            ],
        ];

        SystemSetting::updateOrCreate(
            ['key' => 'integrations.whatsapp.token'],
            ['value' => $data['whatsapp']['token'] ?? ''],
        );
        SystemSetting::updateOrCreate(
            ['key' => 'integrations.whatsapp.waba_id'],
            ['value' => $data['whatsapp']['waba_id'] ?? ''],
        );
        SystemSetting::updateOrCreate(
            ['key' => 'integrations.whatsapp.phone_number_id'],
            ['value' => $data['whatsapp']['phone_number_id'] ?? ''],
        );
        SystemSetting::updateOrCreate(
            ['key' => 'integrations.whatsapp.webhook_verify_token'],
            ['value' => $data['whatsapp']['webhook_verify_token'] ?? ''],
        );
        SystemSetting::updateOrCreate(
            ['key' => 'integrations.alephoo.base_url'],
            ['value' => $data['alephoo']['base_url'] ?? ''],
        );
        SystemSetting::updateOrCreate(
            ['key' => 'integrations.alephoo.api_key'],
            ['value' => $data['alephoo']['api_key'] ?? ''],
        );
        SystemSetting::updateOrCreate(
            ['key' => 'integrations.alephoo.timeout'],
            ['value' => (string) ($data['alephoo']['timeout'] ?? 30)],
        );
        SystemSetting::updateOrCreate(
            ['key' => 'integrations.alephoo.enabled_endpoints'],
            ['value' => $data['alephoo']['enabled_endpoints'] ?? ''],
        );
        foreach ([
            'integrations.alephoo_v3.base_url' => $data['alephoo_v3']['base_url'] ?? '',
            'integrations.alephoo_v3.username' => $data['alephoo_v3']['username'] ?? '',
            'integrations.alephoo_v3.password' => $data['alephoo_v3']['password'] ?? '',
            'integrations.alephoo_v3.timeout' => (string) ($data['alephoo_v3']['timeout'] ?? 30),
            'integrations.autogestion.base_url' => $data['autogestion']['base_url'] ?? '',
            'integrations.autogestion.token' => $data['autogestion']['token'] ?? '',
            'integrations.autogestion.timeout' => (string) ($data['autogestion']['timeout'] ?? 15),
        ] as $settingKey => $settingValue) {
            SystemSetting::updateOrCreate(['key' => $settingKey], ['value' => $settingValue]);
        }

        $after = [
            'whatsapp' => [
                'token' => $data['whatsapp']['token'] ?? '',
                'waba_id' => $data['whatsapp']['waba_id'] ?? '',
                'phone_number_id' => $data['whatsapp']['phone_number_id'] ?? '',
                'webhook_verify_token' => $data['whatsapp']['webhook_verify_token'] ?? '',
            ],
            'alephoo' => [
                'base_url' => $data['alephoo']['base_url'] ?? '',
                'api_key' => $data['alephoo']['api_key'] ?? '',
                'timeout' => (string) ($data['alephoo']['timeout'] ?? 30),
                'enabled_endpoints' => $data['alephoo']['enabled_endpoints'] ?? '',
            ],
            'alephoo_v3' => [
                'base_url' => $data['alephoo_v3']['base_url'] ?? '',
                'username' => $data['alephoo_v3']['username'] ?? '',
                'password' => $data['alephoo_v3']['password'] ?? '',
                'timeout' => (string) ($data['alephoo_v3']['timeout'] ?? 30),
            ],
            'autogestion' => [
                'base_url' => $data['autogestion']['base_url'] ?? '',
                'token' => $data['autogestion']['token'] ?? '',
                'timeout' => (string) ($data['autogestion']['timeout'] ?? 15),
            ],
        ];

        $this->auditService->recordSettingsChange('integrations', $before, $after, $request->user());

        return response()->json([
            'ok' => true,
            'settings' => [
                'integrations' => [
                    'whatsapp' => [
                        'token' => $data['whatsapp']['token'] ?? '',
                        'waba_id' => $data['whatsapp']['waba_id'] ?? '',
                        'phone_number_id' => $data['whatsapp']['phone_number_id'] ?? '',
                        'webhook_verify_token' => $data['whatsapp']['webhook_verify_token'] ?? '',
                    ],
                    'alephoo' => [
                        'base_url' => $data['alephoo']['base_url'] ?? '',
                        'api_key' => $data['alephoo']['api_key'] ?? '',
                        'timeout' => (string) ($data['alephoo']['timeout'] ?? 30),
                        'enabled_endpoints' => $data['alephoo']['enabled_endpoints'] ?? '',
                    ],
                    'alephoo_v3' => $after['alephoo_v3'],
                    'autogestion' => $after['autogestion'],
                ],
            ],
        ]);
    }

    public function testAlephoo(Request $request)
    {
        $data = $request->validate([
            'base_url' => ['nullable', 'url'],
            'api_key' => ['nullable', 'string'],
            'timeout' => ['required', 'integer', 'min:1', 'max:300'],
            'enabled_endpoints' => ['nullable', 'string'],
            'only_alephoo' => ['nullable', 'boolean'],
            'integration' => ['nullable', 'in:alephoo,api_turnos,autogestion'],
            'alephoo_v3.base_url' => ['nullable', 'url'],
            'alephoo_v3.username' => ['nullable', 'string'],
            'alephoo_v3.password' => ['nullable', 'string'],
            'alephoo_v3.timeout' => ['nullable', 'integer', 'min:1', 'max:300'],
            'autogestion.base_url' => ['nullable', 'url'],
            'autogestion.token' => ['nullable', 'string'],
            'autogestion.timeout' => ['nullable', 'integer', 'min:1', 'max:300'],
        ]);

        if (($data['integration'] ?? null) === 'autogestion') {
            $configuration = $data['autogestion'] ?? [];
            $url = trim((string) (($configuration['base_url'] ?? '') ?: $this->settingValue('integrations.autogestion.base_url', '') ?: config('services.turnos_configuration.url', '')));
            $token = trim((string) (($configuration['token'] ?? '') ?: $this->settingValue('integrations.autogestion.token', '') ?: config('services.turnos_configuration.token', '')));
            $timeout = max(1, min(300, (int) (($configuration['timeout'] ?? null) ?: $this->settingValue('integrations.autogestion.timeout', '') ?: config('services.turnos_configuration.timeout', 15))));
            $startedAt = microtime(true);
            try {
                $response = Http::timeout($timeout)->acceptJson()->withToken($token)->get($url);
                $status = $response->status();
                $payload = $response->json();
                $validStructure = is_array($payload)
                    && is_array($payload['specialties'] ?? null)
                    && is_array($payload['doctors_by_specialty'] ?? null)
                    && is_array($payload['health_insurances'] ?? null);
                $ok = $response->successful() && $validStructure;
                $message = $ok
                    ? 'Configuracion de autogestion valida.'
                    : ($response->successful() ? 'La respuesta no tiene la estructura esperada.' : 'Autogestion rechazo la solicitud.');
            } catch (\Throwable $e) {
                $status = null;
                $ok = false;
                $message = $e->getMessage();
            }
            $result = [
                'integration' => 'autogestion',
                'endpoint' => '/api/configuration',
                'method' => 'GET',
                'ok' => $ok,
                'status' => $status,
                'duration_ms' => (int) round((microtime(true) - $startedAt) * 1000),
                'message' => $message,
            ];
            $this->auditService->record('settings', 'autogestion_integration_tested', 'Probo la integracion de autogestion', $request->user(), null, ['meta' => ['passed' => $ok ? 1 : 0, 'total' => 1]]);

            return response()->json([
                'ok' => $ok,
                'summary' => ['passed' => $ok ? 1 : 0, 'failed' => $ok ? 0 : 1, 'total' => 1],
                'results' => [$result],
            ]);
        }

        if (!empty($data['only_alephoo']) || ($data['integration'] ?? null) === 'alephoo') {
            $startedAt = microtime(true);
            try {
                $testV3 = $data['alephoo_v3'] ?? [];
                $response = Http::timeout(max(1, min(300, (int) (
                    ($testV3['timeout'] ?? null)
                    ?: $this->settingValue('integrations.alephoo_v3.timeout', '')
                    ?: config('services.alephoo_v3.timeout', 30)
                ))))
                    ->accept('application/vnd.api+json')
                    ->withBasicAuth(
                        ($testV3['username'] ?? '') ?: $this->settingValue('integrations.alephoo_v3.username', '') ?: (string) config('services.alephoo_v3.username'),
                        ($testV3['password'] ?? '') ?: $this->settingValue('integrations.alephoo_v3.password', '') ?: (string) config('services.alephoo_v3.password'),
                    )
                    ->get(rtrim(
                        ($testV3['base_url'] ?? '') ?: $this->settingValue('integrations.alephoo_v3.base_url', '') ?: (string) config('services.alephoo_v3.base_url'),
                        '/'
                    ) . '/admision/turnos', [
                        'filter[persona]' => 0,
                        'filter[incluirAdHoc]' => 'false',
                        'filter[nocancelado]' => 'true',
                        'offset' => 0,
                        'sort' => '-fecha,-hora',
                        'limit' => 1,
                    ]);
                $status = $response->status();
                $ok = $response->successful();
                $message = $ok
                    ? 'Alephoo respondio correctamente.'
                    : (in_array($status, [401, 403], true) ? 'Alephoo rechazo las credenciales.' : 'Alephoo devolvio un error.');
            } catch (\Throwable $e) {
                $status = null;
                $ok = false;
                $message = $e->getMessage();
            }

            $result = [
                'integration' => 'alephoo',
                'endpoint' => '/admision/turnos',
                'method' => 'GET',
                'ok' => $ok,
                'status' => $status,
                'duration_ms' => (int) round((microtime(true) - $startedAt) * 1000),
                'message' => $message,
            ];
            $this->auditService->record(
                'settings',
                'alephoo_integration_tested',
                'Probo el endpoint de Alephoo',
                $request->user(),
                null,
                ['meta' => ['passed' => $ok ? 1 : 0, 'total' => 1]],
            );

            return response()->json([
                'ok' => $ok,
                'summary' => ['passed' => $ok ? 1 : 0, 'failed' => $ok ? 0 : 1, 'total' => 1],
                'results' => [$result],
            ]);
        }

        $baseUrl = rtrim((string) ($data['base_url']
            ?: $this->settingValue('integrations.alephoo.base_url', '')
            ?: config('services.hospital_person.base_url')), '/');
        $apiKey = (string) ($data['api_key']
            ?: $this->settingValue('integrations.alephoo.api_key', '')
            ?: config('services.hospital_person.api_key'));
        $rawEndpoints = trim((string) ($data['enabled_endpoints'] ?? ''));
        $endpoints = array_values(array_unique(array_filter(array_map(
            fn ($line) => '/' . ltrim(trim(str_replace('\\', '/', $line)), '/'),
            preg_split('/\r\n|\r|\n/', $rawEndpoints) ?: [],
        ))));

        if ($endpoints === []) {
            $endpoints = [
                '/personas/{dni}',
                '/especialidades',
                '/profesionales/{especialidad}',
                '/turnos/{profesional}/{especialidad}/{dias}',
                '/obrasocial',
                '/planes/{id}',
                '/crear/persona',
                '/crear/turno',
                '/cancelarTurnos/{turno}',
            ];
        }

        $rootUrl = str_ends_with($baseUrl, '/personas') ? substr($baseUrl, 0, -9) : $baseUrl;
        $results = [];
        $sampleSpecialtyId = '0';
        $sampleDoctorId = '0';
        $sampleInsuranceId = '0';

        try {
            $probeClient = Http::timeout((int) $data['timeout'])
                ->acceptJson()
                ->withHeaders(['X-API-KEY' => $apiKey]);
            $specialties = $probeClient->get($rootUrl . '/especialidades');
            $specialtyItems = $specialties->successful() && is_array($specialties->json())
                ? $specialties->json()
                : [];
            $sampleSpecialtyId = (string) data_get($specialtyItems, '0.id', '0');

            $insurances = $probeClient->get($rootUrl . '/obrasocial');
            $insuranceItems = $insurances->successful() && is_array($insurances->json())
                ? $insurances->json()
                : [];
            $sampleInsuranceId = (string) data_get($insuranceItems, '0.id', '0');

            if ($sampleSpecialtyId !== '0') {
                $doctors = $probeClient->get($rootUrl . '/profesionales/' . rawurlencode($sampleSpecialtyId));
                $doctorItems = $doctors->successful() && is_array($doctors->json())
                    ? $doctors->json()
                    : [];
                $sampleDoctorId = (string) data_get($doctorItems, '0.id', '0');
            }
        } catch (\Throwable) {
            // Las pruebas individuales mostraran el problema de conexion o autenticacion.
        }

        foreach ($endpoints as $endpoint) {
            $path = str_replace(
                ['{dni}', '{id}', '{obra_social}', '{especialidad}', '{profesional}', '{dias}', '{turno}'],
                ['0', $sampleInsuranceId, $sampleInsuranceId, $sampleSpecialtyId, $sampleDoctorId, '1', '__integration_test__'],
                $endpoint,
            );
            $isMutation = str_starts_with($endpoint, '/crear/')
                || str_starts_with($endpoint, '/cancelarTurnos/');
            $method = $isMutation ? 'OPTIONS' : 'GET';
            $startedAt = microtime(true);

            try {
                $client = Http::timeout((int) $data['timeout'])
                    ->acceptJson()
                    ->withHeaders(['X-API-KEY' => $apiKey]);
                $response = $isMutation
                    ? $client->send('OPTIONS', $rootUrl . $path)
                    : $client->get($rootUrl . $path);
                $status = $response->status();
                $ok = $status < 500 && !in_array($status, [401, 403], true);
                $message = $isMutation
                    ? 'Ruta verificada sin ejecutar la operacion destructiva.'
                    : ($ok ? 'Endpoint accesible.' : 'El endpoint rechazo la solicitud.');
            } catch (\Throwable $e) {
                $status = null;
                $ok = false;
                $message = $e->getMessage();
            }

            $results[] = [
                'integration' => 'api_turnos',
                'endpoint' => $endpoint,
                'method' => $method,
                'ok' => $ok,
                'status' => $status,
                'duration_ms' => (int) round((microtime(true) - $startedAt) * 1000),
                'message' => $message,
            ];
        }

        $passed = count(array_filter($results, fn ($result) => $result['ok']));
        $this->auditService->record(
            'settings',
            'api_turnos_integration_tested',
            'Probo los endpoints de API Turnos',
            $request->user(),
            null,
            ['meta' => ['passed' => $passed, 'total' => count($results)]],
        );

        return response()->json([
            'ok' => $passed === count($results),
            'summary' => [
                'passed' => $passed,
                'failed' => count($results) - $passed,
                'total' => count($results),
            ],
            'results' => $results,
        ]);
    }

    public function saveBot(Request $request)
    {
        $data = $request->validate([
            'inactivity_timeout_minutes' => ['required', 'integer', 'min:1', 'max:10080'],
            'inactivity_timeout_message' => ['required', 'string', 'max:2000'],
            'no_operators_notice_minutes' => ['required', 'integer', 'min:1', 'max:' . BotInactivityService::NOTICE_MAX_WAIT_MINUTES],
            'no_operators_message' => ['required', 'string', 'max:2000'],
            'max_assigned_chats' => ['required', 'integer', 'min:1', 'max:100'],
        ]);

        $before = [
            'inactivity_timeout_minutes' => $this->settingValue('bot.inactivity_timeout_minutes', '1440'),
            'inactivity_timeout_message' => $this->settingValue(
                'bot.inactivity_timeout_message',
                'La conversacion se cerro por inactividad. Si queres continuar, escribinos nuevamente y retomamos desde el inicio.'
            ),
            'no_operators_notice_minutes' => $this->settingValue(
                BotInactivityService::SETTING_NOTICE_MINUTES,
                BotInactivityService::DEFAULT_NOTICE_MINUTES
            ),
            'no_operators_message' => $this->settingValue(
                BotInactivityService::SETTING_NOTICE_MESSAGE,
                BotInactivityService::DEFAULT_NOTICE_MESSAGE
            ),
            'max_assigned_chats' => $this->settingValue('operators.max_assigned_chats', '5'),
        ];

        \DB::transaction(function () use ($data) {
            SystemSetting::updateOrCreate(
                ['key' => 'bot.inactivity_timeout_minutes'],
                ['value' => (string) $data['inactivity_timeout_minutes']],
            );

            SystemSetting::updateOrCreate(
                ['key' => 'bot.inactivity_timeout_message'],
                ['value' => trim($data['inactivity_timeout_message'])],
            );

            SystemSetting::updateOrCreate(
                ['key' => BotInactivityService::SETTING_NOTICE_MINUTES],
                ['value' => (string) $data['no_operators_notice_minutes']],
            );

            SystemSetting::updateOrCreate(
                ['key' => BotInactivityService::SETTING_NOTICE_MESSAGE],
                ['value' => trim($data['no_operators_message'])],
            );

            SystemSetting::updateOrCreate(
                ['key' => 'operators.max_assigned_chats'],
                ['value' => (string) $data['max_assigned_chats']],
            );
        });

        $after = [
            'inactivity_timeout_minutes' => (string) $data['inactivity_timeout_minutes'],
            'inactivity_timeout_message' => trim($data['inactivity_timeout_message']),
            'no_operators_notice_minutes' => (string) $data['no_operators_notice_minutes'],
            'no_operators_message' => trim($data['no_operators_message']),
            'max_assigned_chats' => (string) $data['max_assigned_chats'],
        ];

        $this->auditService->recordSettingsChange('bot', $before, $after, $request->user());

        return response()->json([
            'ok' => true,
            'settings' => [
                'bot' => [
                    'inactivity_timeout_minutes' => (string) $data['inactivity_timeout_minutes'],
                    'inactivity_timeout_message' => trim($data['inactivity_timeout_message']),
                    'no_operators_notice_minutes' => (string) $data['no_operators_notice_minutes'],
                    'no_operators_message' => trim($data['no_operators_message']),
                ],
                'operators' => [
                    'max_assigned_chats' => (string) $data['max_assigned_chats'],
                ],
            ],
        ]);
    }

    public function saveWhatsAppFlow(Request $request)
    {
        if ($request->input('default_flow_id') === 'none') {
            $request->validate([
                'default_flow_id' => ['required', 'in:none'],
            ]);

            $before = ['default_flow_id' => $this->settingValue('whatsapp.default_flow_id')];
            SystemSetting::updateOrCreate(
                ['key' => 'whatsapp.default_flow_id'],
                ['value' => 'none'],
            );
            $this->auditService->recordSettingsChange(
                'whatsapp',
                $before,
                ['default_flow_id' => 'none', 'flow_name' => null],
                $request->user(),
            );

            return response()->json(['ok' => true, 'settings' => ['whatsapp' => ['default_flow_id' => 'none']]]);
        }

        $data = $request->validate([
            'default_flow_id' => ['required', 'integer', 'exists:bot_flows,id'],
        ]);
        $flow = BotFlow::query()
            ->whereKey($data['default_flow_id'])
            ->where('is_active', true)
            ->whereJsonContains('channels', 'whatsapp')
            ->first();

        if (!$flow) {
            return response()->json(['message' => 'El flujo seleccionado debe estar activo y habilitado para WhatsApp.'], 422);
        }

        $before = ['default_flow_id' => $this->settingValue('whatsapp.default_flow_id')];
        SystemSetting::updateOrCreate(
            ['key' => 'whatsapp.default_flow_id'],
            ['value' => (string) $flow->id],
        );
        $after = ['default_flow_id' => $flow->id, 'flow_name' => $flow->name];
        $this->auditService->recordSettingsChange('whatsapp', $before, $after, $request->user());

        return response()->json(['ok' => true, 'settings' => ['whatsapp' => ['default_flow_id' => $flow->id]]]);
    }

    public function saveWebchat(Request $request)
    {
        if (is_string($request->input('flow_schedule'))) {
            $schedule = json_decode($request->input('flow_schedule'), true);
            if (json_last_error() === JSON_ERROR_NONE) {
                $request->merge(['flow_schedule' => $schedule]);
            }
        }

        $flowScheduleRules = [];
        foreach (['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as $day) {
            $flowScheduleRules["flow_schedule.{$day}"] = ['required', 'integer', 'exists:bot_flows,id'];
        }
        $data = $request->validate([
            'enabled' => ['required', 'boolean'], 'availability_mode' => ['required', 'in:always,schedule'],
            'schedule_start' => ['required', 'date_format:H:i'], 'schedule_end' => ['required', 'date_format:H:i'],
            'bot_available_outside_schedule' => ['required', 'boolean'],
            'offline_message' => ['required', 'string', 'max:1000'], 'title' => ['required', 'string', 'max:100'],
            'subtitle' => ['nullable', 'string', 'max:100'],
            'logo' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,svg', 'max:2048'],
            'flow_schedule' => ['required', 'array'],
            'outside_schedule_flow_id' => ['nullable', 'integer', 'exists:bot_flows,id'],
            'holiday_flow_id' => ['nullable', 'integer', 'exists:bot_flows,id'],
            ...$flowScheduleRules,
        ]);
        // Multipart forms deliver booleans as "0" / "1" strings. Normalize the
        // value before persisting and returning it so the settings UI receives a
        // real boolean after saving.
        $data['enabled'] = $request->boolean('enabled');
        $data['bot_available_outside_schedule'] = $request->boolean('bot_available_outside_schedule');
        $data['outside_schedule_flow_id'] = filled($data['outside_schedule_flow_id'] ?? null)
            ? (int) $data['outside_schedule_flow_id']
            : null;
        $data['holiday_flow_id'] = filled($data['holiday_flow_id'] ?? null)
            ? (int) $data['holiday_flow_id']
            : null;
        unset($data['logo']);

        if ($request->hasFile('logo')) {
            $currentLogo = $this->settingValue('webchat.logo_url', '');
            $path = $request->file('logo')->store('webchat/logos', 'public');
            $data['logo_url'] = '/storage/'.$path;

            if (str_starts_with($currentLogo, '/storage/webchat/logos/')) {
                Storage::disk('public')->delete(ltrim(substr($currentLogo, strlen('/storage/')), '/'));
            }
        }
        $flowIds = collect($data['flow_schedule'])
            ->push($data['outside_schedule_flow_id'] ?? null)
            ->push($data['holiday_flow_id'] ?? null)
            ->filter()
            ->unique()
            ->values();
        if ($flowIds->isNotEmpty()) {
            $eligibleFlowCount = BotFlow::query()
                ->whereIn('id', $flowIds)
                ->where('is_active', true)
                ->whereJsonContains('channels', 'webchat')
                ->count();
            if ($eligibleFlowCount !== $flowIds->count()) {
                return response()->json(['message' => 'Los flujos seleccionados deben estar activos y habilitados para Webchat.'], 422);
            }
        }
        $before = SystemSetting::query()->where('key', 'like', 'webchat.%')->pluck('value', 'key')->all();
        $flowSchedule = $data['flow_schedule'];
        unset($data['flow_schedule']);
        foreach ($data as $key => $value) {
            SystemSetting::updateOrCreate(['key' => 'webchat.'.$key], ['value' => is_bool($value) ? ($value ? '1' : '0') : (string) ($value ?? '')]);
        }
        SystemSetting::updateOrCreate(
            ['key' => 'webchat.flow_schedule'],
            ['value' => json_encode($flowSchedule, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)],
        );
        $data['flow_schedule'] = $flowSchedule;
        $this->auditService->recordSettingsChange('webchat', $before, $data, $request->user());
        return response()->json(['ok' => true, 'settings' => ['webchat' => $data]]);
    }

    public function updateUserRole(Request $request, User $user)
    {
        $data = $request->validate([
            'role_id' => ['required', 'integer', 'exists:roles,id'],
        ]);

        $actor = $request->user();
        $targetRole = Role::query()->findOrFail($data['role_id']);

        if ($actor && (int) $actor->id === (int) $user->id) {
            return response()->json([
                'ok' => false,
                'message' => 'No podes cambiar tu propio rol desde este modulo.',
            ], 422);
        }

        $currentRoleName = $user->roleName();
        $currentRoleLabel = $user->roleLabel();
        $targetRoleName = $targetRole->normalizedName();
        $targetRoleLabel = $targetRole->displayName();

        if ($currentRoleName === 'admin' && $targetRoleName !== 'admin') {
            $adminCount = User::query()->where('is_active', true)
                ->with('role')
                ->get(['id', 'role_id'])
                ->filter(fn (User $candidate) => $candidate->roleName() === 'admin')
                ->count();

            if ($adminCount <= 1) {
                return response()->json([
                    'ok' => false,
                    'message' => 'No podes quitar el ultimo administrador del sistema.',
                ], 422);
            }
        }

        $user->update([
            'role_id' => $targetRole->id,
        ]);

        $user->load('role');

        $this->auditService->recordUserRoleChange(
            $user,
            $currentRoleLabel,
            $targetRoleLabel,
            $actor,
        );

        return response()->json([
            'ok' => true,
            'user' => $this->userPayload($user),
        ]);
    }

    public function storeUser(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'lowercase', 'email', 'max:255', 'unique:users,email'],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
            'password' => ['required', 'confirmed', Password::defaults()],
            'assignment_specialties' => ['nullable', 'array', 'max:100'],
            'assignment_specialties.*.specialty_id' => ['nullable', 'string', 'max:80'],
            'assignment_specialties.*.name' => ['required', 'string', 'max:120'],
            'assignment_specialties.*.aliases' => ['nullable', 'array', 'max:20'],
            'assignment_specialties.*.aliases.*' => ['string', 'max:120'],
            'assignment_specialties.*.priority' => ['required', 'integer', 'min:1', 'max:10'],
        ]);

        $role = Role::query()->findOrFail($data['role_id']);
        $user = User::create([
            'name' => trim($data['name']),
            'email' => strtolower(trim($data['email'])),
            'role_id' => $data['role_id'],
            'password' => Hash::make($data['password']),
            'validated' => true,
            'requestsPassword' => true,
            'is_active' => true,
            'assignment_specialties' => in_array($role->normalizedName(), ['admin', 'operator'], true)
                ? $this->normalizeAssignmentSpecialties($data['assignment_specialties'] ?? [])
                : [],
        ])->load('role');

        $this->auditService->record('users', 'created', "Creo el usuario {$user->name}", $request->user(), $user, [
            'target_user' => $user->only(['id', 'name', 'email']),
            'after' => ['role' => $user->roleLabel(), 'status' => 'Activo'],
        ]);

        return response()->json(['ok' => true, 'user' => $this->userPayload($user)], 201);
    }

    public function updateUser(Request $request, User $user)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'lowercase', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
            'assignment_specialties' => ['nullable', 'array', 'max:100'],
            'assignment_specialties.*.specialty_id' => ['nullable', 'string', 'max:80'],
            'assignment_specialties.*.name' => ['required', 'string', 'max:120'],
            'assignment_specialties.*.aliases' => ['nullable', 'array', 'max:20'],
            'assignment_specialties.*.aliases.*' => ['string', 'max:120'],
            'assignment_specialties.*.priority' => ['required', 'integer', 'min:1', 'max:10'],
        ]);

        if ((int) $request->user()->id === (int) $user->id && (int) $data['role_id'] !== (int) $user->role_id) {
            return response()->json(['message' => 'No podes cambiar tu propio rol desde este modulo.'], 422);
        }

        $targetRole = Role::query()->findOrFail($data['role_id']);
        if ($user->is_active && $user->roleName() === 'admin' && $targetRole->normalizedName() !== 'admin' && $this->activeAdminCount() <= 1) {
            return response()->json(['message' => 'No podes quitar el ultimo administrador activo del sistema.'], 422);
        }

        $before = [
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->roleLabel(),
            'assignment_specialties' => $user->assignment_specialties ?? [],
        ];
        $assignmentSpecialties = in_array($targetRole->normalizedName(), ['admin', 'operator'], true)
            ? (array_key_exists('assignment_specialties', $data)
                ? $this->normalizeAssignmentSpecialties($data['assignment_specialties'] ?? [])
                : ($user->assignment_specialties ?? []))
            : [];
        $user->update([
            'name' => trim($data['name']),
            'email' => strtolower(trim($data['email'])),
            'role_id' => $targetRole->id,
            'assignment_specialties' => $assignmentSpecialties,
        ]);
        $user->load('role');
        $after = [
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->roleLabel(),
            'assignment_specialties' => $user->assignment_specialties ?? [],
        ];

        if ($before !== $after) {
            $this->auditService->record('users', 'updated', "Actualizo el usuario {$user->name}", $request->user(), $user, [
                'target_user' => $user->only(['id', 'name', 'email']), 'before' => $before, 'after' => $after,
            ]);
        }

        return response()->json(['ok' => true, 'user' => $this->userPayload($user)]);
    }

    public function updateUserSpecialties(Request $request, User $user)
    {
        $user->loadMissing('role');

        if (! $user->canHandleChats()) {
            return response()->json(['message' => 'Solo se pueden configurar especialidades para operadores.'], 422);
        }

        $data = $request->validate([
            'assignment_specialties' => ['nullable', 'array', 'max:100'],
            'assignment_specialties.*.specialty_id' => ['nullable', 'string', 'max:80'],
            'assignment_specialties.*.name' => ['required', 'string', 'max:120'],
            'assignment_specialties.*.aliases' => ['nullable', 'array', 'max:20'],
            'assignment_specialties.*.aliases.*' => ['string', 'max:120'],
            'assignment_specialties.*.priority' => ['required', 'integer', 'min:1', 'max:10'],
        ]);

        $before = $user->assignment_specialties ?? [];
        $specialties = $this->normalizeAssignmentSpecialties($data['assignment_specialties'] ?? []);
        $user->update(['assignment_specialties' => $specialties]);

        if ($before !== $specialties) {
            $this->auditService->record('users', 'assignment_specialties_updated', "Actualizo las especialidades de derivacion de {$user->name}", $request->user(), $user, [
                'target_user' => $user->only(['id', 'name', 'email']),
                'before' => ['assignment_specialties' => $before],
                'after' => ['assignment_specialties' => $specialties],
            ]);
        }

        return response()->json(['ok' => true, 'assignment_specialties' => $specialties]);
    }

    public function updateUserStatus(Request $request, User $user)
    {
        $data = $request->validate(['is_active' => ['required', 'boolean']]);
        $activate = (bool) $data['is_active'];

        if (! $activate && (int) $request->user()->id === (int) $user->id) {
            return response()->json(['message' => 'No podes dar de baja tu propio usuario.'], 422);
        }
        if (! $activate && $user->is_active && $user->roleName() === 'admin' && $this->activeAdminCount() <= 1) {
            return response()->json(['message' => 'No podes dar de baja al ultimo administrador activo.'], 422);
        }

        $previous = (bool) $user->is_active;
        $user->update(['is_active' => $activate, 'deactivated_at' => $activate ? null : now(), 'deactivated_by' => $activate ? null : $request->user()->id]);

        if (! $activate && Schema::hasTable('sessions')) {
            DB::table('sessions')->where('user_id', $user->id)->delete();
        }

        if ($previous !== $activate) {
            $event = $activate ? 'reactivated' : 'deactivated';
            $verb = $activate ? 'Reactivo' : 'Dio de baja';
            $this->auditService->record('users', $event, "{$verb} al usuario {$user->name}", $request->user(), $user, [
                'target_user' => $user->only(['id', 'name', 'email']),
                'before' => ['status' => $previous ? 'Activo' : 'Inactivo'],
                'after' => ['status' => $activate ? 'Activo' : 'Inactivo'],
            ]);
        }

        return response()->json(['ok' => true, 'user' => $this->userPayload($user->load('role'))]);
    }

    public function resetUserPassword(Request $request, User $user)
    {
        if ((int) $request->user()->id === (int) $user->id) {
            return response()->json(['message' => 'Cambia tu propia contraseña desde la pantalla de perfil.'], 422);
        }

        $data = $request->validate(['password' => ['required', 'confirmed', Password::defaults()]]);
        $user->update(['password' => Hash::make($data['password']), 'requestsPassword' => true]);

        if (Schema::hasTable('sessions')) {
            DB::table('sessions')->where('user_id', $user->id)->delete();
        }

        $this->auditService->record('security', 'password_reset_by_admin', "Restablecio la contrasena de {$user->name}", $request->user(), $user, [
            'target_user' => $user->only(['id', 'name', 'email']),
        ]);

        return response()->json(['ok' => true, 'user' => $this->userPayload($user->load('role'))]);
    }

    public function exportConfiguration(Request $request)
    {
        $payload = $this->configurationExportPayload($request);
        $filename = 'config-export-' . now()->format('Y-m-d_His') . '.json';

        $this->auditService->recordConfigurationExport($request->user(), [
            'filename' => $filename,
            'flows_count' => count($payload['bot_flows'] ?? []),
        ]);

        return response()->streamDownload(function () use ($payload) {
            echo json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }, $filename, [
            'Content-Type' => 'application/json; charset=UTF-8',
        ]);
    }

    public function importConfiguration(Request $request)
    {
        $data = $request->validate([
            'file' => ['required', 'file', 'mimetypes:application/json,text/plain', 'max:5120'],
        ]);

        $contents = File::get($data['file']->getRealPath());

        try {
            $payload = json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw ValidationException::withMessages([
                'file' => 'El archivo seleccionado no contiene un JSON valido.',
            ]);
        }

        if (!is_array($payload) || !isset($payload['settings']) || !isset($payload['bot_flows'])) {
            throw ValidationException::withMessages([
                'file' => 'El archivo no tiene el formato esperado para una exportacion de configuracion.',
            ]);
        }

        $summary = DB::transaction(function () use ($payload) {
            return [
                'settings' => $this->importSettings($payload['settings'] ?? []),
                'flows' => $this->importFlows($payload['bot_flows'] ?? []),
            ];
        });

        $this->auditService->recordConfigurationImport($request->user(), [
            'settings_imported' => $summary['settings']['imported'] ?? 0,
            'flows_processed' => $summary['flows']['processed'] ?? 0,
        ]);

        return response()->json([
            'ok' => true,
            'message' => 'La configuracion se importo correctamente. Se recomienda recargar la pantalla.',
            'summary' => $summary,
        ]);
    }

    protected function resolveCurrentUserId(Request $request): ?int
    {
        return $request->user()?->id ? (int) $request->user()->id : null;
    }

    protected function activeAdminCount(): int
    {
        return User::query()->where('is_active', true)->with('role')->get(['id', 'role_id'])
            ->filter(fn (User $candidate) => $candidate->roleName() === 'admin')->count();
    }

    protected function userPayload(User $user): array
    {
        return [
            'id' => $user->id, 'name' => $user->name, 'email' => $user->email,
            'validated' => (bool) $user->validated, 'requests_password' => (bool) $user->requestsPassword,
            'role_id' => (int) $user->role_id, 'role_name' => $user->roleName(), 'role_label' => $user->roleLabel(),
            'is_active' => (bool) $user->is_active, 'deactivated_at' => $user->deactivated_at?->toIso8601String(),
            'created_at' => $user->created_at?->toIso8601String(),
        ];
    }

    private function normalizeAssignmentSpecialties(array $specialties): array
    {
        return collect($specialties)
            ->map(function (array $specialty) {
                $name = trim((string) ($specialty['name'] ?? ''));
                $aliases = collect($specialty['aliases'] ?? [])
                    ->map(fn ($alias) => trim((string) $alias))
                    ->filter()
                    ->unique(fn ($alias) => mb_strtolower($alias))
                    ->values()
                    ->all();

                return [
                    'specialty_id' => trim((string) ($specialty['specialty_id'] ?? '')),
                    'name' => $name,
                    'aliases' => $aliases,
                    'priority' => max(1, min(10, (int) ($specialty['priority'] ?? 1))),
                ];
            })
            ->filter(fn (array $specialty) => $specialty['name'] !== '')
            ->unique(fn (array $specialty) => mb_strtolower($specialty['specialty_id'].'|'.$specialty['name']))
            ->values()
            ->all();
    }

    protected function configurationExportPayload(Request $request): array
    {
        $settings = SystemSetting::query()
            ->orderBy('key')
            ->pluck('value', 'key');

        $flows = BotFlow::query()
            ->with(['nodes' => fn ($query) => $query->orderBy('id')])
            ->orderBy('id')
            ->get();

        return [
            'exported_at' => now()->toIso8601String(),
            'exported_by' => [
                'id' => $request->user()?->id,
                'name' => $request->user()?->name,
                'email' => $request->user()?->email,
            ],
            'settings' => $settings,
            'bot_flows' => $flows->map(fn (BotFlow $flow) => [
                'id' => $flow->id,
                'name' => $flow->name,
                'description' => $flow->description,
                'is_active' => (bool) $flow->is_active,
                'is_default' => (bool) $flow->is_default,
                'channels' => $flow->channels ?? ['whatsapp'],
                'start_node_id' => $flow->start_node_id,
                'nodes' => $flow->nodes->map(fn (BotNode $node) => [
                    'id' => $node->id,
                    'key' => $node->key,
                    'type' => $node->type,
                    'body' => $node->body,
                    'settings' => $node->settings ?? [],
                    'next_node_id' => $node->next_node_id,
                ])->values()->all(),
            ])->values()->all(),
        ];
    }

    protected function importSettings(array $settings): array
    {
        $allowedPrefixes = ['general.', 'integrations.', 'bot.', 'operators.', 'whatsapp.', 'webchat.', 'chat_panel.'];
        $imported = 0;

        foreach ($settings as $key => $value) {
            $key = trim((string) $key);

            if ($key === '') {
                continue;
            }

            $allowed = collect($allowedPrefixes)->contains(fn (string $prefix) => str_starts_with($key, $prefix));

            if (!$allowed) {
                continue;
            }

            SystemSetting::updateOrCreate(
                ['key' => $key],
                ['value' => is_scalar($value) || $value === null ? (string) ($value ?? '') : json_encode($value)],
            );

            $imported++;
        }

        return [
            'imported' => $imported,
        ];
    }

    protected function importFlows(array $flows): array
    {
        $processed = 0;
        $importedDefaultFlowName = null;

        foreach ($flows as $candidateFlow) {
            if (!empty($candidateFlow['is_default'])) {
                $importedDefaultFlowName = trim((string) ($candidateFlow['name'] ?? ''));
                break;
            }
        }

        foreach ($flows as $flowData) {
            $name = trim((string) ($flowData['name'] ?? ''));

            if ($name === '') {
                continue;
            }

            $flow = BotFlow::query()->withTrashed()->where('name', $name)->first();

            if ($flow) {
                if ($flow->trashed()) {
                    $flow->restore();
                }

                $flow->update([
                    'description' => $flowData['description'] ?? null,
                    'start_node_id' => null,
                    'is_active' => (bool) ($flowData['is_active'] ?? true),
                    'is_default' => false,
                    'channels' => $flowData['channels'] ?? ['whatsapp'],
                ]);
            } else {
                $flow = BotFlow::query()->create([
                    'name' => $name,
                    'description' => $flowData['description'] ?? null,
                    'start_node_id' => null,
                    'is_active' => (bool) ($flowData['is_active'] ?? true),
                    'is_default' => false,
                    'channels' => $flowData['channels'] ?? ['whatsapp'],
                ]);
            }

            BotNode::query()->withTrashed()->where('flow_id', $flow->id)->forceDelete();

            $idMap = [];
            $nodes = is_array($flowData['nodes'] ?? null) ? $flowData['nodes'] : [];

            foreach ($nodes as $nodeData) {
                $originalNodeId = isset($nodeData['id']) ? (int) $nodeData['id'] : null;

                $node = BotNode::query()->create([
                    'flow_id' => $flow->id,
                    'key' => $nodeData['key'] ?? null,
                    'type' => $nodeData['type'] ?? 'text',
                    'body' => $nodeData['body'] ?? null,
                    'settings' => [],
                    'next_node_id' => null,
                ]);

                if ($originalNodeId) {
                    $idMap[$originalNodeId] = $node->id;
                }
            }

            $newNodes = BotNode::query()->where('flow_id', $flow->id)->orderBy('id')->get()->values();

            foreach ($nodes as $index => $nodeData) {
                $node = $newNodes[$index] ?? null;

                if (!$node) {
                    continue;
                }

                $node->update([
                    'settings' => $this->remapNodeReferences($nodeData['settings'] ?? [], $idMap),
                    'next_node_id' => $this->mappedNodeId($nodeData['next_node_id'] ?? null, $idMap),
                ]);
            }

            $flow->update([
                'start_node_id' => $this->mappedNodeId($flowData['start_node_id'] ?? null, $idMap),
                'is_default' => $importedDefaultFlowName !== null && $name === $importedDefaultFlowName,
            ]);

            $processed++;
        }

        if ($importedDefaultFlowName !== null) {
            BotFlow::query()
                ->where('name', '!=', $importedDefaultFlowName)
                ->update(['is_default' => false]);
        }

        return [
            'processed' => $processed,
        ];
    }

    protected function remapNodeReferences(mixed $value, array $idMap): mixed
    {
        if (!is_array($value)) {
            return $value;
        }

        $keysToMap = ['next_node_id', 'error_next_node_id', 'not_found_next_node_id'];
        $result = [];

        foreach ($value as $key => $item) {
            if (in_array((string) $key, $keysToMap, true)) {
                $result[$key] = $this->mappedNodeId($item, $idMap);
                continue;
            }

            $result[$key] = is_array($item) ? $this->remapNodeReferences($item, $idMap) : $item;
        }

        return $result;
    }

    protected function mappedNodeId(mixed $originalId, array $idMap): ?int
    {
        $originalId = (int) ($originalId ?? 0);

        if ($originalId <= 0) {
            return null;
        }

        return $idMap[$originalId] ?? null;
    }

    protected function settingValue(string $key, string $default = ''): string
    {
        return (string) (SystemSetting::query()->where('key', $key)->value('value') ?? $default);
    }
}
