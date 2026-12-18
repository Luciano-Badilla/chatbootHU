# Unificación de chats de WhatsApp y Webchat

Estado: **diseño aprobado, sin implementar**. Última revisión: 18/12/2026.

## Objetivo

Que la conversación de un paciente que pasa de WhatsApp al Webchat sea **un solo chat**: los mensajes de ambos canales caen en el mismo chat, el operador ve todo junto y responde desde un único lugar.

## Situación actual

- WhatsApp funciona como puerta de entrada: el bot manda un botón con enlace al Webchat. En 60 días se enviaron 13.468 enlaces y se abrieron 11.462.
- La atención real ocurre en el Webchat (DNI, turnos, operadores). En 30 días, 86 chats de WhatsApp tuvieron respuesta de operador contra 3.332 de Webchat.
- WhatsApp ya tiene **un chat por teléfono**: el mensaje entrante busca el chat por `contact_id` y lo reutiliza.
- El enlace lleva el token `wa_ref` y `webchat_referrals` guarda el chat de WhatsApp de origen (`source_chat_id`). Hoy el Webchat ignora ese vínculo y crea un contacto anónimo (`webchat:<token>`) y un chat nuevo.
- El token de sesión del Webchat (`hu.webchat.resume_token` en `localStorage`) **sigue guardado aunque el chat se cierre**; solo se borra si el chat ya no existe.

## Decisiones tomadas

1. **WhatsApp es la única puerta de entrada.** El Webchat deja de crear chats: solo se entra con un enlace enviado por WhatsApp o con una sesión ya abierta.
2. **Se unifica de aquí en adelante.** No se fusionan chats existentes por aproximación: emparejarlos por horario es ambiguo (de 8 chats de Webchat abiertos, 7 tenían dos o más enlaces candidatos) y podría mezclar a dos pacientes.
3. **Los chats viejos se fusionan cuando el paciente vuelve**, en el momento en que llegan juntos el `wa_ref` y el token del navegador. Se fusiona sin preguntar.
4. **El chat unificado tiene su propio canal, `multiple`**, y cada mensaje guarda el canal por el que viajó.
5. **El paciente ve en el Webchat todos los mensajes**, también los de WhatsApp.
6. **El color de toda la burbuja indica el canal**, y además cada mensaje lleva un ícono del canal.
7. **El envío del enlace por WhatsApp queda como funciona hoy:** lo manda el flujo del bot de WhatsApp, sin límite de frecuencia.
8. **El bot responde por el canal del mensaje que recibe**, sin importar el canal del chat.
9. **El flujo de WhatsApp no se interrumpe**, tampoco con un operador atendiendo. Si termina después de enviar el enlace y el paciente vuelve a escribir, arranca de nuevo y lo vuelve a enviar.
10. **Los dos flujos están aislados:** ninguno puede modificar el paso, las variables ni el estado del otro.
11. **Las alertas por WhatsApp** ("tenés una respuesta en el chat web") quedan para una etapa posterior.

## Entrada al Webchat

| Llega con | Resultado |
|---|---|
| `wa_ref` válido + token del navegador de un chat anónimo | **Fusión**: el chat viejo de Webchat se une al chat de WhatsApp |
| Solo `wa_ref` válido | Se conecta al chat de WhatsApp de origen, sin crear contacto ni chat |
| Solo token del navegador | Continúa su chat, como hoy |
| Nada, o `wa_ref` usado o vencido sin sesión | **No se crea chat**: se muestra el aviso para ir a WhatsApp |

Cuando se conecta a un chat de WhatsApp:

- No se pide el nombre: ya se conoce por el contacto de WhatsApp.
- Si el chat de WhatsApp estaba cerrado (hoy se archiva al enviar el enlace de reprogramación), se reabre.
- Se genera la sesión de Webchat sobre ese chat (`webchat_token`) y queda marcado como unificado.

### Aviso cuando no hay chat

- Texto del tipo "Para chatear, escribinos por WhatsApp", con un botón que abre WhatsApp (`wa.me`) y el mensaje ya escrito.
- El bloqueo se aplica también en el servidor: el endpoint que hoy crea chats debe rechazar el pedido sin `wa_ref` válido.

### Transición

Las sesiones anónimas que ya existen siguen funcionando mientras el chat esté abierto. Cuando se cierra, el paciente entra por WhatsApp.

### A quién afecta

- Quien no tenga WhatsApp no puede usar el Webchat.
- Si el flujo de WhatsApp está desactivado o falla, tampoco se puede entrar.
- Los enlaces directos al Webchat publicados (por ejemplo, en la web del hospital) van a mostrar el aviso. Conviene reemplazarlos por un enlace a WhatsApp.

## Fusión de chats viejos

- **Sobrevive el chat de WhatsApp**, porque está atado al teléfono.
- **Fusión suave, sin mover mensajes**: el chat de Webchat queda cerrado con `merged_into_chat_id` apuntando al de WhatsApp. El chat unificado muestra sus mensajes como historial anterior. Es reversible y no altera las métricas de los chats viejos.
- **El token del navegador pasa al chat unificado**, así la sesión del paciente sigue funcionando sin que haga nada.
- Si el chat viejo ya fue fusionado con otro teléfono, no se vuelve a fusionar: el navegador pasa al chat del nuevo teléfono.
- Si el chat viejo está abierto con operador asignado, el chat unificado hereda el operador, el estado de atención y la etiqueta.

## Envío y recepción en un chat unificado

- `chats.channel` pasa a `multiple`. Todo el código que hoy distingue `webchat` de `whatsapp` tiene que contemplar este valor.
- El **operador** responde siempre por el Webchat.
- El **bot** responde por el canal del mensaje que lo disparó.
- **Si el paciente escribe por WhatsApp**:
  - El mensaje se guarda en el chat unificado con `channel = whatsapp` y el operador lo ve.
  - El flujo de bot de WhatsApp corre como hoy, con o sin operador atendiendo, responde **por WhatsApp** y manda el enlace.
- Los chats que nunca pasaron al Webchat siguen respondiendo por WhatsApp como hoy.

## Interfaz del panel

### Lista de chats

- Un chat `multiple` muestra **los dos íconos** (`WhatsAppIcon` y `MessagesSquare`, los que ya usa `ChatSidebar.tsx`).
- Aparece al filtrar por WhatsApp y por Webchat.
- Nuevo filtro **"Unificados"**.

### Burbujas de mensaje

Se aplica en el panel del operador y en el Webchat del paciente. El color de toda la burbuja depende del remitente **y** del canal. Webchat mantiene los colores actuales; WhatsApp usa verdes. Todos cumplen contraste mínimo 4,5:1 con texto blanco.

| Remitente | Webchat (actual) | WhatsApp (nuevo) |
|---|---|---|
| Paciente | `#2b5f90` (6,7:1) | `#1f7a58` (5,3:1) |
| Operador | `#013765` (12,1:1) | `#0b5a40` (8,2:1) |
| Bot | `slate-600` `#475569` (7,6:1) | `#3f5f53` (7,1:1) |

- Cada mensaje lleva un **ícono chico del canal** junto a la hora, con `title` y `aria-label` ("Enviado por WhatsApp" / "Enviado por Webchat"). El ícono hace que el canal no dependa solo del color.
- En chats que no están unificados el ícono puede omitirse, porque todos los mensajes son del mismo canal.
- Después de unificar, los mensajes verdes son los del paciente por WhatsApp, las respuestas del flujo de WhatsApp y el historial previo.

## Seguridad

Al unificar, el enlace de WhatsApp pasa a dar acceso al historial del paciente. Por eso el `wa_ref`:

- Es de **un solo uso**: al consumirse se guarda qué chat de Webchat lo usó.
- **Vence** a las 24 h de enviado.
- Si llega usado o vencido, el Webchat se comporta como si no hubiera `wa_ref`.
- **Se consume recién en el navegador del teléfono.** WhatsApp abre los enlaces en su navegador interno y el Webchat salta solo al externo: si el token se gastara en el primer paso, el paciente llegaría con un enlace ya usado.

## Cambios de datos

| Tabla | Cambio |
|---|---|
| `chat_channel_states` | Tabla nueva: posición y estado del flujo por chat y canal. |
| `messages` | Nueva columna `channel` (`whatsapp` / `webchat`). Se completa con `chats.channel` para los mensajes existentes, **por lotes** (son ~363.000 filas en producción). |
| `chats` | `channel` admite el valor `multiple`. `merged_into_chat_id` (chat que absorbió a este) y `unified_at` (cuándo se unificó). |
| `webchat_referrals` | `consumed_at` y `webchat_chat_id` (quién consumió el token). El vencimiento se calcula desde `sent_at`. |

## Métricas

- Se calculan a partir de `messages.channel`.
- Un chat `multiple` cuenta en WhatsApp y en Webchat según los canales en los que tuvo mensajes en el período, y **una sola vez en el total**.

## Aislamiento de los flujos

Regla: **un flujo no puede interferir en el otro.**

- Tabla nueva (por ejemplo `chat_channel_states`): cada canal tiene su propio flujo, nodo, paso, `bot_enabled`, estado y **variables, incluidos los datos del paciente** (DNI y `persona_*`). Una búsqueda por otro DNI en un canal no cambia los datos del otro.
- Las esperas, el avance automático y los nodos diferidos se ejecutan sobre el estado de su canal.
- El reinicio, el fin de flujo y el vencimiento por inactividad de un canal no tocan el otro.
- Operador, estado de atención, etiqueta y archivado son del chat, no de un flujo:
  - **Que un operador tome el chat apaga solo el bot de Webchat.**
  - Un flujo no puede cerrar ni archivar el chat si lo atiende un operador o si el otro canal sigue activo.
  - Si el flujo de WhatsApp llega a una derivación y el chat ya tiene operador, no reasigna ni repite el aviso.
- Los mensajes que no responden a uno del paciente salen por el canal de su último mensaje.
- El panel muestra los datos del paciente del flujo de Webchat, que es donde se atiende.

## Etapas de implementación

1. **Migraciones** y relleno de `messages.channel` por lotes.
2. **Guardar el canal en cada mensaje** nuevo, en todos los puntos que crean mensajes (entrantes y salientes de ambos canales).
3. **Burbujas por canal** con colores e ícono. Funciona apenas existe `messages.channel`, aunque todavía no haya chats unificados.
4. **Entrada al Webchat**: los casos de entrada, el aviso para ir a WhatsApp, el token de un solo uso y la fusión suave.
5. **Mensajes de WhatsApp en chats unificados**: separar el estado del bot por canal, guardar los mensajes en el chat unificado y correr el flujo de WhatsApp.
6. **Lista de chats**: canal `multiple`, doble ícono y filtro "Unificados".
7. **Dashboard y métricas**: contar por el canal de cada mensaje.

## Requisito previo: ambiente de prueba

Hoy no hay forma segura de probar: `phpunit.xml` no tiene base de prueba configurada, así que los tests usarían la base de producción. Antes de implementar las etapas 4 y 5 hace falta una copia de la base y, idealmente, un número de WhatsApp de prueba.

## Para más adelante

- **Alertas por WhatsApp**: si el paciente no vio la respuesta del Webchat en X minutos y no tiene notificaciones push, avisarle por WhatsApp sin contenido, con el enlace. Fuera de las 24 h requiere plantilla aprobada.
