# Plan de testeo para el reordenamiento del proyecto

Estado: **propuesta, nada se ejecutó**. Ningún test se corre sin autorización expresa y solo en el entorno aislado descrito en la sección 0.

## Idea general

Para cada punto del reordenamiento hay un grupo de **pruebas de caracterización**: describen cómo se comporta HOY el sistema, tienen que pasar en verde sobre el código actual (línea base), y se vuelven a correr, sin tocarlas, después de cada cambio. Si algo se pone en rojo, el cambio rompió comportamiento (o la prueba describía mal el sistema, y eso se discute aparte).

Reglas del método:

1. **Línea base primero.** Se escriben las pruebas, se corren sobre el código actual y tienen que pasar. Se commitean solas (`test: línea base de X`).
2. **El refactor va en otro commit.** Nunca se modifica una prueba en el mismo commit que el código que prueba.
3. **Se compara el antes y el después.** Se guarda el reporte de la línea base (JUnit XML y snapshots) y se compara con el de después.
4. **Candados de estructura.** Algunos puntos tienen una prueba que hoy está en rojo a propósito (por ejemplo, "no quedan `env()` en `app/`"). Se marcan aparte: rojo antes, verde después. No cuentan para la línea base.
5. Los datos de prueba son **inventados** (factories y fixtures). Nunca se copian datos reales de pacientes.

## 0. Prerrequisito de seguridad (antes de correr cualquier cosa)

**Hallazgo importante:** [phpunit.xml](../phpunit.xml) tiene comentadas las líneas de `DB_CONNECTION` y `DB_DATABASE`, y 8 de los tests existentes usan `RefreshDatabase`. Hoy, `php artisan test` correría contra la base configurada en `.env`, que es la de **producción**, y `RefreshDatabase` ejecuta migraciones destructivas. Por eso no se corre ningún test hasta resolver esto.

Medidas (se aplican y se revisan antes de la primera ejecución):

| # | Medida | Para qué |
|---|---|---|
| 0.1 | En `phpunit.xml` forzar `DB_CONNECTION=sqlite` y `DB_DATABASE=:memory:` con `force="true"` | La base de producción queda fuera de alcance |
| 0.2 | Guardia en `tests/TestCase.php`: abortar si `APP_ENV != testing` o si la conexión no es sqlite/`chatboot_test` | Segunda barrera si alguien cambia la config |
| 0.3 | `Http::preventStrayRequests()` + `Http::fake()` global | Ninguna prueba llega a WhatsApp, Alephoo ni OpenStreetMap |
| 0.4 | `Mail`, `Queue`, `Storage` y `Notification` en modo fake; `LOG_CHANNEL=null`; `CACHE_DRIVER=array` | Nada de mails, push ni archivos reales, y no se ensucia `laravel.log` |
| 0.5 | Broker MQTT efímero de pruebas (contenedor descartable en un puerto aparte) o, si no se arma, `MQTT_HOST` apuntando a un puerto cerrado | Sin tocar el Mosquitto real que usa el panel |
| 0.6 | Verificar leyendo (sin correr) que las migraciones sean compatibles con sqlite. Si no lo son, usar un esquema `chatboot_test` en el MySQL existente (requiere crear esa base: autorización tuya) | Poder construir el esquema de pruebas |
| 0.7 | Factories y fixtures inventados: `Chat`, `Message`, `Contact`, `BotFlow`, `BotNode`, `User` y payloads de webhook en `tests/Fixtures/whatsapp/*.json` | Datos controlados y sin información real |
| 0.8 | Los tests Breeze del esqueleto (login, registro, perfil) se dejan, pero solo corren bajo la misma guardia | No hay que borrar nada |

Comandos previstos (solo tras tu autorización, dentro del contenedor de la app):

```bash
php artisan test --env=testing --log-junit=/tmp/baseline.xml     # línea base
php artisan test --env=testing --log-junit=/tmp/despues.xml      # después del cambio
```

## Bloque previo: pruebas de lo recién construido

La recuperación de chats sin respuesta (`bot:recover-unanswered-chats`) todavía no tiene pruebas. Se prueba primero para tener una red sobre esa parte:

- Chat en el nodo inicial, último mensaje del paciente de hace 5 minutos → reintenta el bot (máximo 3 veces, 2 minutos de separación).
- Chat a mitad de flujo, o con 3 intentos → `tag = sin_respuesta`, `bot_enabled = false`, queda pendiente de asignación.
- Chat de más de 90 minutos, chat con operador, chat con bot apagado, chat cuyo último mensaje es del bot → no se toca.
- WhatsApp inalcanzable → no hace nada.
- `--dry-run` no modifica nada. Al cerrar el chat se limpia la etiqueta.

## Punto 1. Basura en la raíz del repositorio

Cambio: `git rm` de `connect()`, `disconnect()`, `getMessage())`, `name`, `toDateTimeString()`, `laravel.log` y los dos CSV.

| Prueba | Antes | Después |
|---|---|---|
| Ningún archivo de `app/`, `config/`, `routes/`, `resources/`, `deploy/` ni `README` referencia esos nombres (búsqueda automática) | verde | verde |
| La aplicación arranca: `artisan route:list` y `artisan about` terminan sin error | verde | verde |
| Snapshot de `route:list` (URI, método, nombre, middleware) idéntico | verde | verde |
| `npm run build` termina sin errores | verde | verde |
| Candado: la raíz solo contiene archivos de una lista permitida | **rojo** | verde |

Antes de borrar los CSV se revisa a mano si tienen datos reales.

## Punto 2. Publicador MQTT único

Cambio: crear `MqttPublisher` y reemplazar los 29 `new MqttClient` y los ~14 métodos `publish*`.

Pruebas de caja negra con un broker de pruebas, que escuchan `#` y comparan temas y payloads (sin los campos volátiles como ids de cliente y timestamps). Valen igual antes y después:

| Evento | Se verifica |
|---|---|
| Mensaje entrante de WhatsApp | tema `chat/{id}/...`, claves del payload, cantidad de publicaciones |
| Mensaje saliente del bot y de un operador | ídem |
| Cambio de estado de mensaje (enviado, entregado, leído, fallido) | tema `.../status` y estado |
| Mensaje de Webchat | tema y payload |
| Archivar, reabrir y reiniciar chat (inactividad, link de reprogramación, recuperación) | tema y payload, incluida la etiqueta |
| Activar o desactivar el bot, tomar o liberar un chat | ídem |
| Disponibilidad de operadores (login, logout, control) | ídem |
| Campañas | evento por destinatario |
| **Broker caído** | la petición responde bien, en menos de 3 segundos y sin excepción |

Candado: no queda ningún `new MqttClient` fuera de `MqttPublisher` (rojo antes, verde después).

## Punto 3. Cliente único de la API de WhatsApp (Graph API)

Cambio: crear `WhatsAppCloudClient` con el token, la versión y el manejo de errores en un solo lugar.

Con `Http::fake()` y grabación de las peticiones, se compara cada llamada saliente:

- Texto, botones, lista, botón con enlace, plantilla, imagen, documento, audio, ubicación y contacto: se verifica URL (con versión `v22.0`), cabecera `Authorization: Bearer`, y cuerpo JSON campo por campo.
- Marcar como leído y descarga de media.
- Sincronización de plantillas y prueba de conexión desde Configuración.
- Respuestas 4xx, 5xx y timeout: el `Message` queda con el mismo estado de error y el chat no queda a medias.
- Cambiar `WHATSAPP_GRAPH_VERSION` cambia todas las URLs (hoy solo algunas lo respetan, así que este caso empieza rojo y se anota).

Candado: ninguna URL `graph.facebook.com` fuera del cliente.

## Punto 4. `env()` fuera de `config/`

Cambio: mover las 38 llamadas a `config/*.php`.

| Prueba | Antes | Después |
|---|---|---|
| El host MQTT toma `MQTT_HOST` y, si falta, `VITE_MOSQUITTO_HOST` | verde | verde |
| Si no hay ninguno, se lanza el mismo error | verde | verde |
| Las demás claves migradas devuelven el mismo valor con las mismas variables de entorno | verde | verde |
| Todo lo anterior con `config:cache` activo (en un directorio de caché aparte, nunca el de producción) | verde | verde |
| Candado: cero `env(` dentro de `app/` | **rojo** | verde |

## Punto 5. Capa común del frontend (`lib/api.ts`, `lib/format.ts`)

Hoy no hay corredor de pruebas de JavaScript. Se propone agregar `vitest` como dependencia de desarrollo (cambio en `package.json`, a autorizar).

- Unitarias de los helpers: formato de fecha y hora en `es-AR` (casos de borde: nulo, texto inválido, medianoche, zona horaria), cabecera CSRF y manejo de errores y de 419.
- `tsc --noEmit`: se guarda la **cantidad de errores de la línea base** y no puede aumentar.
- `npm run build` sin errores y tamaño del bundle comparado (tolerancia 5 %).
- Lista de comprobación manual con 8 acciones del panel (enviar mensaje, tomar chat, guardar configuración, subir archivo, etc.), hecha por vos.

Candado: no quedan `meta[name="csrf-token"]` armados a mano en las Pages.

## Punto 6. Partir `WhatsAppController` (el más riesgoso)

Cambio: separar el motor del bot, los servicios por tipo de nodo, el cliente de Alephoo y el envío de medios, sin cambiar el comportamiento.

Este es el grupo más grande, y hay que escribirlo **antes** de mover una sola línea:

1. **Webhook**: verificación GET (challenge y token inválido); POST de texto, botón interactivo, respuesta de plantilla (`type: button` con `context.id`), imagen, audio, documento, ubicación y contacto; mensaje duplicado (mismo `wamid`) ignorado; estados `sent/delivered/read/failed`.
2. **Motor del bot** con un flujo de prueba que cubre cada tipo de nodo: mensaje, botones, lista, enlace, entrada de texto con validación, `person_lookup`, `person_create`, `appointment_lookup`, `appointment_create`, selección de Alephoo, contacto, media, correo, derivación a operador y avance automático. Por cada caso se verifica el nodo actual, `bot_state` (variables, `pending_input`, `handoff`), los `Message` creados y las llamadas salientes grabadas.
3. **Casos de borde del bot**: respuesta fuera del flujo, reinicio tras el último nodo, "nuevo turno" con el enlace de reprogramación y el archivado posterior, inactividad de 10 minutos y chat con operador (el bot no responde).
4. **Envíos manuales del operador**: `sendMedia`, `sendContact` y `sendLocation`, con validaciones y errores.
5. **Contrato público**: la lista de métodos públicos del controlador que usan otras clases (por ejemplo `publishMessageStatus`, `retryUnansweredBot`, `markChatWithoutReply`) se mantiene con las mismas firmas.
6. **Rutas**: snapshot de `route:list` idéntico (URI, método, nombre, middleware). Las acciones internas pueden cambiar de clase.
7. **Alephoo**: con `Http::fake` se compara la consulta por DNI, la creación de personas y de turnos, y el manejo de timeout (30 segundos): mismas peticiones y mismo comportamiento ante error.

Se hace en etapas chicas, y después de cada una se vuelve a correr todo el grupo.

## Punto 7. Partir los componentes gigantes del frontend

- `npm run build` y `tsc --noEmit` sin errores nuevos.
- Backend: para cada página Inertia (`assertInertia`), el componente y las claves de las props no cambian.
- Prueba de humo con navegador automatizado (Playwright) contra el entorno de pruebas: cada pantalla carga sin errores de consola y se ven sus elementos clave.
- Lista de comprobación manual para el Bot Flow Builder: abrir un flujo, mover un nodo, guardar y volver a abrir (se compara el JSON guardado).
- Tamaño del bundle comparado con la línea base.

## Orden de trabajo sugerido

1. Aplicar el prerrequisito de seguridad (sección 0) y revisarlo juntos.
2. Pruebas del bloque previo (recuperación de chats) y de los puntos 1 y 4.
3. Pruebas y refactor de los puntos 2 y 3 (uno por vez).
4. Pruebas del punto 6 completas, en verde sobre el código actual, y recién ahí empezar a partirlo.
5. Puntos 5 y 7 en el frontend.

## Qué necesito de vos

- Autorización para tocar `phpunit.xml` y `tests/` (sección 0).
- Elegir dónde se corren las pruebas: sqlite en memoria (recomendado, no crea nada) o un esquema `chatboot_test` en el MySQL existente.
- Autorización para agregar `vitest` y `@playwright/test` como dependencias de desarrollo.
