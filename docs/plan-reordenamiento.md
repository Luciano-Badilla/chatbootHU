# Plan de reordenamiento: estado

Tareas ordenadas de menor a mayor riesgo. Cada una se marca al terminarla.
El detalle de las pruebas de cada punto está en [plan-de-testeo-refactor.md](plan-de-testeo-refactor.md).

Leyenda: ✅ corregido · 🔄 en curso · ⏳ pendiente

## Completado antes de esta lista

| Qué | Estado | Commit |
|---|---|---|
| Punto 1: limpiar archivos sueltos de la raíz | ✅ | `1a035f6` |
| Plan de testeo del reordenamiento | ✅ | `85f0a0e` |
| Punto 4: `env()` fuera de `config/` (MQTT, WhatsApp, API de personas) | ✅ | `77642b8`, `ad38c59`, `9c5360d` |
| Aviso y archivado de chats en espera sin operador disponible | ✅ | `84ee4a7` |
| `CLAUDE.md` y skill `huni-chat-convenciones` | ✅ | `d92b520` |

## Lista de tareas

| # | Tarea | Riesgo | Estado |
|---|---|---|---|
| 1 | Reiniciar workers y scheduler | Muy bajo | ✅ 31/12/2026 |
| 2 | Prerrequisito de pruebas (`phpunit.xml` y guardia en `tests/`) | Muy bajo | ✅ 31/12/2026 |
| 3 | Candado del punto 4 (prueba que falla si vuelve un `env()` en `app/`) | Muy bajo | ✅ 31/12/2026 |
| 4 | Campos en Configuración para el aviso de falta de operadores (texto y minutos) | Bajo | ✅ 31/12/2026 |
| 5 | Punto 5: capa común del frontend (`lib/api.ts` y `lib/format.ts`) | Bajo | ✅ 31/12/2026 (tandas 1, 2, 3, 4a, 4b, 4c y 4d) |
| 6 | Reemplazar los literales de estado (`'pending_assignment'`, `'archived'`, `'assigned'`) por constantes | Bajo a medio | ✅ 31/12/2026 (`fb58d2e`) |
| 7 | Punto 3: cliente único de WhatsApp (Graph API) | Medio | ✅ 31/12/2026 (`abcf6f8` y `4e0e051`) |
| 8 | Punto 2: publicador MQTT único | Medio | 🔄 tanda 1 hecha (`c0f89e8`); falta `WhatsAppController` |
| 9 | Punto 7: partir los componentes gigantes del frontend | Medio | ⏳ |
| 10 | Duplicados en `BotInactivityService` (los dos bloques de archivado) | Medio | ⏳ |
| 11 | Punto 6: partir `WhatsAppController` | Alto | ⏳ |
| 12 | Una sola función para las 3 pruebas de integraciones de `SettingsPanel` (aviso del script de revisión) | Bajo | ⏳ |
| 13 | Miniaturas de Almacenamiento: permisos de `storage/app/storage-thumbs` (error 500) y archivos ausentes en disco (404) | Bajo | ⏳ |
| 14 | Compresor de imágenes para que los archivos no llenen el disco tan rápido | Medio | ⏳ a diseñar |

`config:cache` queda fuera de la lista: es una decisión de despliegue y no una tarea de código.

## Notas por tarea

**1. Reiniciar workers y scheduler: no hizo falta.**
- El worker (`chatboot-campaign-worker`) corre con `--max-time=3600`: se recicla solo cada hora. Su última carga fue el 31/12 a las 16:54, así que ya tiene todo el código commiteado.
- El scheduler (`chatboot-scheduler`) usa `schedule:work`, que lanza un proceso nuevo de `schedule:run` cada minuto: ya ejecuta el código actual. Se comprobó en la práctica: el archivado de chats sin asignar corrió con el código nuevo sin reiniciarlo.
- Reiniciar los servicios además requiere `sudo`, que pide contraseña.

**2. Prerrequisito de pruebas.**
- `phpunit.xml` pasa a sqlite en memoria y fuerza valores inertes (cola, broadcast y log en `null`, MQTT en `127.0.0.1`, credenciales de WhatsApp y de la API de personas falsas).
- `tests/CreatesApplication.php` aborta **antes** de que `RefreshDatabase` migre si la base no es sqlite en memoria o una base cuyo nombre termine en `_test`.
- `tests/TestCase.php` activa `Http::preventStrayRequests()`.
- Se comprobó que, con la configuración real de producción (MySQL, entorno `local`), la guardia abortaría. No se corrió ningún test.
- **Limitación detectada:** 4 migraciones usan `ALTER TABLE ... MODIFY` (solo MySQL) y no corren en sqlite. Para probar con el esquema completo hay que crear una base MySQL `chatboot_test`. Decisión pendiente.

**3. Candado del punto 4.** `tests/Unit/NoEnvOutsideConfigTest.php` recorre `app/`, `routes/`, `bootstrap/`, `database/` y `resources/views/` con el analizador de PHP (ignora comentarios, textos y métodos llamados `env`). No arranca la aplicación ni usa la base. El detector se verificó sin PHPUnit con 9 casos de prueba: encuentra 19 llamadas en un commit viejo del controlador y 0 en el código actual.

**4. Campos del aviso de falta de operadores.** `SettingsController` lee, valida (1 a 120 minutos; texto hasta 2000 caracteres) y guarda `bot.no_operators_notice_minutes` y `bot.no_operators_message`; `SettingsPanel` tiene un grupo nuevo "Aviso por falta de operadores". Los valores por defecto y los nombres de clave viven una sola vez, como constantes públicas de `BotInactivityService`. Auditoría (`AuditService`, `AuditPanel`) con nombres legibles, changelog y `npm run build` hechos. Mientras nadie edite los campos, el comportamiento no cambia (5 minutos y el texto actual).

**5. Capa común del frontend (primera tanda).** Nuevos `resources/js/lib/api.ts` (`API_BASE` única sin barra final, `csrfToken`, `apiUrl`, `apiFetch`, `getErrorMessage`) y `resources/js/lib/format.ts` (`formatDate` dd/mm/aaaa, `formatDateTime`, `formatBytes`, `formatNumber`), con 11 pruebas en `format.test.ts` (vitest 2, `npm test`; funciones puras, sin base ni servidor). Migradas: QuickRepliesPanel y AgendaPanel (fetch → `apiFetch`), StoragePanel, Dashboard, MyProfile y SettingsPanel (formatos y `getErrorMessage`). Cambio visible: las fechas del Dashboard, Mi perfil y Almacenamiento pasan a dd/mm/aaaa (`formatCompactDate` del Dashboard, de 2 dígitos de año, queda aparte). **Quedan por migrar** las otras ~9 pantallas con su propio `API_BASE`, ~95 `fetch` y las lecturas del token CSRF: se hace en tandas posteriores, sin urgencia.

**5 (tanda 2).** Migrados a `apiFetch`: AuditPanel, CampaignsPanel, OperatorControl, SettingsPanel, NewWhatsAppChatDialog y CampaignIndividualDialog (≈37 `fetch`); se eliminaron 6 lecturas/ayudantes manuales del token CSRF y las últimas definiciones de `API_BASE` con `VITE_API_BASE_URL`. Las fechas de inicio de campañas pasan a `formatDateTime`. Probado con navegador (Playwright en contenedor descartable): Auditoría, Control de operadores, Campañas, Configuración (solo validación inválida, sin guardar), campaña individual real sobre el chat de prueba y campaña programada (texto "Inicio:" verificado). **Pendiente:** extraer a una función las 3 llamadas repetidas a `/api/settings/integrations/test` de SettingsPanel. **Quedan por migrar** (tandas 3 y 4): ChatInfo, Webchat, MessagePanel, AppShell, webPush, ChatSidebar, ChatPanel, ChatMain, BotFlowBuilder y los formateadores del calendario.

## Tareas agregadas después

**12. Pruebas de integraciones de `SettingsPanel`.** `handleTestAlephoo`, `handleTestAdditionalIntegration` y la prueba por catálogo arman cada una el mismo envío a `/api/settings/integrations/test` (URL, clave y timeout de Alephoo, datos de Alephoo v3 y de Autogestión). Hay que extraer una función `probarIntegracion(campos propios)` que arme el cuerpo común. Ya estaba duplicado antes de la tanda 2. Riesgo bajo, pero **no se puede probar con clics** porque llama a sistemas externos reales: se verifica compilando y comparando campo por campo lo que envía cada llamada antes y después.

**13. Miniaturas de Almacenamiento.** En la prueba con navegador del 31/12/2026, de 35 miniaturas pedidas: 22 dieron 500 y 13 dieron 404; ninguna cargó.
- **500:** `www-data` no puede crear `storage/app/storage-thumbs` (`storage/app` es de `hospital:www-data` con modo 755). Arreglo: crear esa carpeta vacía con dueño `www-data` (requiere autorización: modifica el servidor).
- **404:** `thumbnailPath` devuelve nulo; puede ser que el archivo original ya no exista en disco o que la imagen no se pudo procesar. Hay que investigar cuál de las dos causas es y cuántos casos hay.
- En pantalla no se rompe (muestra el ícono de imagen), pero los operadores no ven vistas previas.

**14. Compresor de imágenes (a diseñar).** Las imágenes llegan en alta calidad y pesan mucho: Almacenamiento mostró 9 GB usados, 11.446 adjuntos de chats y 168 GB libres. Preguntas a resolver antes de implementar:
- Si comprime al recibir (WhatsApp ya recomprime las que recibe; las de webchat y las del operador no) o también de forma retroactiva sobre lo existente.
- Si reemplaza el original o guarda una copia: reemplazar libera disco pero es irreversible. Hay que decidir si alguna imagen (por ejemplo clínica) debe conservarse sin pérdida.
- Calidad y tamaño máximo objetivo, formatos (JPEG/PNG/WebP) y dónde corre (cola `campaigns` o una nueva).
- Cómo medir el ahorro: Almacenamiento ya tiene el resumen por categoría. Con backup previo y `--dry-run` que informe cuánto se ahorraría antes de tocar un solo archivo.
- Riesgo medio-alto por el reemplazo de archivos: se entrega apagado y acotado, como todo comportamiento automático nuevo.

**5 (tanda 3).** Migrados: ChatInfo (9 `fetch`, incluido el genérico de las acciones de administrador, y la construcción de URLs de multimedia con `apiUrl`), MessagePanel, AppShell (latido de presencia del operador) y `lib/webPush.ts` (ahora con una función `sendJson` en vez de tres envíos casi iguales). Las fechas de ChatInfo y del selector de rango (`DateRangePicker`: se eliminaron `formatIsoDay` y `formatNumericDay`) pasan a `formatDate`/`formatDateTime`, que ganaron un texto alternativo opcional para fechas ausentes. Cambio visible: encabezado del calendario en dd/mm/aaaa (con novedad en el changelog). **Webchat pasa a la tanda 4** (canal de pacientes). `formatLongDate` del calendario de feriados se mantiene a propósito (formato largo con día de la semana). **Pruebas con navegador hechas (31/12/2026):** ChatInfo en solo lectura (auditoría, mensajes y multimedia con 200; 5 imágenes cargan), latido de AppShell (3 en 75 s, todos 200), selectores de rango de las 4 pantallas (dd/mm/aaaa) y reabrir + finalizar atención sobre el chat de prueba 10245 (200 y 200; el chat quedó archivado con el bot activo, sin mensajes nuevos). Web push verificado a mano por el responsable (31/12/2026): apagar y prender la campana del panel de mensajes funciona y los avisos llegan (cubre guardar y borrar la suscripción de `webPush.ts`); queda sin probar el push del webchat. El historial de ChatInfo mostró una sola fecha en pantalla.

**5 (tanda 4a y código muerto de ChatPanel).** Se borró `updateOperatorPresence` (tenía un `return` en la primera línea desde el commit `cb55a11`) y sus 5 llamadas. Las direcciones sueltas de AppSidebar, GuestLayout, Login, Dashboard, OperatorControl y SettingsPanel pasaron a `apiUrl`, y BotFlowBuilder importa `API_BASE`. Probado con navegador (solo lectura) y con un operador de prueba: tomar un chat, enviar un mensaje y finalizar la atención funcionaron sin errores. Hallazgo pendiente: en `ChatPanel.tsx` el aviso "Terminaste de atender a…" (`finishAttentionPrompt`) ya no se abre desde ningún lugar (solo hay `set...(null)`), así que ese aviso y sus dos funciones son código inalcanzable desde el mismo commit `cb55a11`. Para las pruebas automáticas: el cuadro de texto del webchat no envía con Enter, solo con el botón "Enviar mensaje".

**5 (tandas 4b, 4c y 4d, cierre).** 4b: ChatSidebar, ChatPanel y ChatMain (21 `fetch`, enlaces y logo). 4c: BotFlowBuilder (22 `fetch`, ya sin `API_BASE` propia) y Webchat (3 `fetch`, logos y multimedia). Probado con navegador: operador y chat de prueba (tomar, enviar texto e imagen, buscar ubicación, agenda, finalizar), constructor de flujos con un flujo de prueba (16 llamadas en 200/201; el flujo 7 y sus 6 nodos `qa_*` quedan en la papelera) y webchat como paciente (inicio, envío, imagen y ubicación). 4d: la prueba `resources/js/lib/api.candado.test.ts` falla si fuera de `lib/api.ts` aparece `VITE_APP_URL`, una `API_BASE` propia, la lectura del token CSRF o un `fetch` directo no permitido (excepciones: `StoragePanel` y los 2 diccionarios del corrector de `ChatMain`). Se sacó `VITE_API_BASE_URL` del `.env.example` y del README; el `.env` del servidor la conserva, sin efecto. Notas: el flujo del webchat con "Práctica" muestra textos y cierra la conversación (no pide imagen); los cuadros de texto del webchat y del operador solo envían con el botón, no con Enter.

**6 (cierre).** 155 literales de estado reemplazados por constantes de `Chat` en 14 archivos (`fb58d2e`), con `ATTENTION_BOT` y `ATTENTION_ASSIGNED` nuevas. Probado con navegador (contadores, filtros, Dashboard, Control de operadores y ciclo de vida de un chat de prueba) sin diferencias con la base. Quedan como texto a propósito: las claves de salida de la API (`ChatController` y `DashboardMetricsService`), los nombres de filtro que consume el frontend y los textos equivalentes en el frontend (TypeScript no puede importar constantes de PHP).

**7 (tanda 1).** Nuevo `WhatsAppCloudClient` (token, phone id, WABA y versión: Configuración primero, `.env` de respaldo; métodos `sendMessage`, `uploadMedia`, `mediaInfo`, `downloadMedia`, `templatesPage`). Migrados `BotInactivityService`, `WhatsAppTemplateMessageService` y `WhatsAppTemplateSyncService`; probado a mano con WhatsApp, sin errores en el log. Hoy no hay versión, token ni phone id guardados en Configuración: todo sale del `.env` (`v22.0`). **Falta la tanda 2:** ~17 llamadas en `WhatsAppController` (envíos del operador y del bot, subida y descarga de archivos).

**7 (tanda 2, cierre).** `WhatsAppController` usa el cliente único en sus 16 llamadas (12 envíos, 2 subidas, datos y descarga de media); se borraron los helpers de token y phone id y un `Log::info` de depuración. `downloadMedia` no manda `Accept: application/json` (es un archivo binario). Probado a mano por el usuario: envíos del operador, recepción de archivos y flujos del bot, sin errores en el log. Queda fuera el ping de conectividad a `graph.facebook.com` de `RecoverUnansweredBotChats`.

**8 (tanda 1).** Nuevo `MqttPublisher` (`publish` y `publishMany`, QoS 0, sin excepciones; puerto y tiempos de 1 s en `config/mqtt.php`). Migrados 10 bloques en 6 archivos (login, `ChatController`, `OperatorControlController`, `WebchatController`, el job de campañas y `BotInactivityService`). Los 5 bloques que esperaban hasta 60 s al broker ahora esperan 1 s; el log de un fallo pasa a `warning` y el host ausente se avisa una sola vez. Probado con navegador y chats de prueba: chat nuevo, tomar, mensajes, finalizar, reinicio del paciente, login/logout en el Control de operadores y archivado por inactividad (11 min), todo en vivo y sin errores. **No probado:** pausar o reanudar el bot con el botón (el usuario de prueba no tiene el permiso), reasignar y cambiar disponibilidad desde el Control de operadores, y el archivado de chats de campaña. **Falta la tanda 2:** los bloques de `WhatsAppController`.

## Otros commits de la serie

| Qué | Commit |
|---|---|
| Borrar el aviso de finalizar atención de `ChatPanel` (inalcanzable desde `cb55a11`) | `7e2cd27` |
| Nombres legibles en los mensajes de validación de Configuración | `e2438fb` |
| `revisar-diff.sh`: no marca etiquetas de `lang/`, la URL de Graph ni la conexión MQTT dentro de sus clientes únicos | `2df4e10`, `1951337`, `5823c3d` |

## Otros pendientes (sin número)

- **Logs:** el entorno se llama `local` (no `production`), así que hay que buscar `local.ERROR`. Rotación del archivo único (`LOG_CHANNEL=daily`, requiere editar el `.env`). Hay 2 jobs fallidos en la cola sin investigar.
- **Errores de `MQTT Error (message status)`** en el log (socket cerrado): código de `WhatsAppController`, se revisa en la tanda 2 de la tarea 8.
- **Dashboard:** etiquetas del eje X en inglés.
- **Agenda:** el borrado definitivo no pide confirmación.
- **Configuración:** un campo de minutos vacío manda 0 y da error 422.
- **Duplicados:** los `where('attention_status', …)` repetidos son candidatos a scopes del modelo (tareas 10 y 11).
- **Pruebas PHP:** falta decidir dónde correrlas (entorno aislado; 4 migraciones son solo de MySQL).
- **Datos de prueba en producción:** campaña 297, flujo de bot 7 con sus nodos (en la papelera) y chats "QA Prueba…" archivados. El usuario de prueba 19 queda desactivado.
- **Frontend:** los textos de estado (`'assigned'`, `'archived'`…) siguen escritos a mano en TypeScript.
