# Clientes únicos, configuración y constantes

Esta lista se actualiza cada vez que se cierra un punto del plan de reestructuración
([docs/plan-de-testeo-refactor.md](../../../../docs/plan-de-testeo-refactor.md)).

## Configuración (`config/`)

| Qué | Dónde leerlo | Variables de entorno |
|---|---|---|
| Host del broker MQTT | `config('mqtt.host')` | `MQTT_HOST` y, si falta, `VITE_MOSQUITTO_HOST` |
| WhatsApp (token, phone id, WABA id, verify token, versión de Graph) | `config('whatsapp.access_token')`, `.phone_id`, `.waba_id`, `.verify_token`, `.graph_version` | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_WABA_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_GRAPH_VERSION` |
| API de personas del hospital | `config('services.hospital_person.base_url')`, `.api_key` | `HOSPITAL_PERSON_API_BASE`, `HOSPITAL_PERSON_API_KEY` |
| Alephoo v3 | `config('services.alephoo_v3.*')` | `ALEPHOO_V3_*` |

Lo guardado desde Configuración (tabla `system_settings`) tiene prioridad sobre el `.env`, que queda como respaldo.

## Constantes de modelos

| Constante | Valor |
|---|---|
| `Chat::STATUS_OPEN`, `Chat::STATUS_CLOSED` | `open`, `closed` |
| `Chat::ATTENTION_PENDING_ASSIGNMENT`, `Chat::ATTENTION_ARCHIVED` | `pending_assignment`, `archived` |
| `Chat::CLOSED_BY_SYSTEM` | `system` |
| `Chat::STATE_NO_OPERATORS_NOTICE` | clave de `bot_state` del aviso de falta de operadores |
| `Message::SUBTYPE_CONTACT`, `Message::SUBTYPE_OPERATOR` | `contact`, `operator` |

Todavía hay muchos lugares del código con estos valores escritos a mano (por ejemplo `'assigned'` no tiene constante). Al tocar un archivo, usar la constante en lo que se modifica.

## Clientes únicos

| Servicio | Estado |
|---|---|
| Publicar por MQTT | **Pendiente (punto 2 del plan).** Hoy hay ~29 `new MqttClient` repartidos en 7 archivos. Cuando exista `MqttPublisher`, usarlo siempre. |
| API de WhatsApp (Graph API) | `App\Services\WhatsAppCloudClient` (`sendMessage`, `uploadMedia`, `mediaInfo`, `downloadMedia`, `templatesPage`). Usarlo siempre; no armar URLs de `graph.facebook.com` a mano. |
| Alephoo / API de personas | **Pendiente (punto 6 del plan).** Hoy está dentro de `WhatsAppController`. |
| Enviar un texto del sistema al paciente (Webchat o WhatsApp) | `BotInactivityService::sendSystemText()` (privado). Para uso externo habrá que extraerlo. |

## Estados de espera de operador

Un chat `pending_assignment` sin operador se resuelve según quién escribió último
(`BotInactivityService::unassignedChatAction()`): si fue el operador, se archiva por inactividad;
si fue el paciente y no hay operadores con lugar, se le avisa una vez y queda en cola.
