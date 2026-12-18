# Unificación de chats de WhatsApp y Webchat

Estado: **diseño aprobado, sin implementar**.

## Objetivo

Que la conversación de un paciente que pasa de WhatsApp al Webchat sea **un solo chat**: los mensajes de ambos canales caen en el mismo chat, el operador ve todo junto y responde desde un único lugar.

## Situación actual

- WhatsApp funciona como puerta de entrada: el bot manda un botón con enlace al Webchat. En 60 días se enviaron 13.468 enlaces y se abrieron 11.462.
- La atención real ocurre en el Webchat (DNI, turnos, operadores). En 30 días, 86 chats de WhatsApp tuvieron respuesta de operador contra 3.332 de Webchat.
- WhatsApp ya tiene **un chat por teléfono**: el mensaje entrante busca el chat por `contact_id` y lo reutiliza.
- El enlace lleva el token `wa_ref` y `webchat_referrals` guarda el chat de WhatsApp de origen (`source_chat_id`). Hoy el Webchat ignora ese vínculo y crea un contacto anónimo (`webchat:<token>`) y un chat nuevo.
- El token de sesión del Webchat (`hu.webchat.resume_token` en `localStorage`) **sigue guardado aunque el chat se cierre**; solo se borra si el chat ya no existe.

## Decisiones tomadas

1. **Se unifica de aquí en adelante.** No se fusionan chats existentes por aproximación: emparejarlos por horario es ambiguo (de 8 chats de Webchat abiertos, 7 tenían dos o más enlaces candidatos) y podría mezclar a dos pacientes.
2. **Los chats viejos se fusionan cuando el paciente vuelve**, en el momento en que llegan juntos el `wa_ref` y el token del navegador.
3. **En un chat unificado, operador y bot envían siempre por el Webchat**, nunca por WhatsApp.
4. **El color de toda la burbuja indica el canal**, y además cada mensaje lleva un ícono del canal.
5. **Las alertas por WhatsApp** ("tenés una respuesta en el chat web") quedan para una etapa posterior.

## Entrada al Webchat: los cuatro casos

| Llega con | Resultado |
|---|---|
| `wa_ref` válido + token del navegador | **Fusión**: el chat viejo de Webchat se une al chat de WhatsApp |
| Solo `wa_ref` válido | Se conecta al chat de WhatsApp de origen, sin crear contacto ni chat |
| Solo token del navegador | Continúa su chat de Webchat, como hoy |
| Nada | Chat nuevo de Webchat, como hoy |

Cuando se conecta a un chat de WhatsApp:

- No se pide el nombre: ya se conoce por el contacto de WhatsApp.
- Si el chat de WhatsApp estaba cerrado (hoy se archiva al enviar el enlace de reprogramación), se reabre.
- Se genera la sesión de Webchat sobre ese chat (`webchat_token`) y queda marcado como unificado.

## Fusión de chats viejos

- **Sobrevive el chat de WhatsApp**, porque está atado al teléfono.
- **Fusión suave, sin mover mensajes**: el chat de Webchat queda cerrado con `merged_into_chat_id` apuntando al de WhatsApp. El chat unificado muestra sus mensajes como historial anterior. Es reversible y no altera las métricas de los chats viejos.
- **El token del navegador pasa al chat unificado**, así la sesión del paciente sigue funcionando sin que haga nada.
- Si el chat viejo ya fue fusionado con otro teléfono, no se vuelve a fusionar: el navegador pasa al chat del nuevo teléfono.
- Si el chat viejo está abierto con operador asignado, el chat unificado hereda el operador, el estado de atención y la etiqueta.

## Envío y recepción en un chat unificado

- `chats.channel` del chat unificado pasa a `webchat`, así que todo lo que envían operador y bot sale por el Webchat con la lógica actual.
- **Si el paciente escribe por WhatsApp**:
  - El mensaje se guarda en el chat unificado con `channel = whatsapp` y el operador lo ve.
  - El flujo de bot de WhatsApp no corre.
  - El bot responde **por WhatsApp** con el enlace para seguir en el Webchat, como máximo una vez cada cierto tiempo (a definir, por ejemplo 30 minutos), para no repetir el enlace en cada mensaje.
- Los chats que nunca pasaron al Webchat siguen respondiendo por WhatsApp como hoy.

## Interfaz del panel

### Lista de chats

- Un chat unificado muestra **los dos íconos** (`WhatsAppIcon` y `MessagesSquare`, los que ya usa `ChatSidebar.tsx`).
- Aparece al filtrar por WhatsApp y por Webchat.
- Nuevo filtro **"Unificados"**.

### Burbujas de mensaje

El color de toda la burbuja depende del remitente **y** del canal. Webchat mantiene los colores actuales; WhatsApp usa verdes. Todos cumplen contraste mínimo 4,5:1 con texto blanco.

| Remitente | Webchat (actual) | WhatsApp (nuevo) |
|---|---|---|
| Paciente | `#2b5f90` (6,7:1) | `#1f7a58` (5,3:1) |
| Operador | `#013765` (12,1:1) | `#0b5a40` (8,2:1) |
| Bot | `slate-600` `#475569` (7,6:1) | `#3f5f53` (7,1:1) |

- Cada mensaje lleva un **ícono chico del canal** junto a la hora, con `title` y `aria-label` ("Enviado por WhatsApp" / "Enviado por Webchat"). El ícono hace que el canal no dependa solo del color.
- En chats que no están unificados el ícono puede omitirse, porque todos los mensajes son del mismo canal.
- Con la regla de envío, después de unificar los mensajes verdes serán casi siempre del paciente o del historial previo.

## Seguridad

Al unificar, el enlace de WhatsApp pasa a dar acceso al historial del paciente. Por eso el `wa_ref`:

- Es de **un solo uso**: al consumirse se guarda qué chat de Webchat lo usó.
- **Vence** a las 24 h de enviado.
- Si llega usado o vencido, el Webchat se comporta como si no hubiera `wa_ref`.

## Cambios de datos

| Tabla | Cambio |
|---|---|
| `messages` | Nueva columna `channel` (`whatsapp` / `webchat`). Se completa con `chats.channel` para los mensajes existentes, **por lotes** (son ~363.000 filas en producción). |
| `chats` | `merged_into_chat_id` (chat que absorbió a este) y `unified_at` (cuándo se unificó). |
| `webchat_referrals` | `consumed_at` y `webchat_chat_id` (quién consumió el token). El vencimiento se calcula desde `sent_at`. |

## Etapas de implementación

1. **Migraciones** y relleno de `messages.channel` por lotes.
2. **Guardar el canal en cada mensaje** nuevo, en todos los puntos que crean mensajes (entrantes y salientes de ambos canales).
3. **Burbujas por canal** con colores e ícono. Funciona apenas existe `messages.channel`, aunque todavía no haya chats unificados.
4. **Entrada al Webchat**: los cuatro casos, token de un solo uso y fusión suave.
5. **Mensajes de WhatsApp en chats unificados**: guardar sin correr el flujo de WhatsApp y responder con el enlace con límite de frecuencia.
6. **Lista de chats**: doble ícono y filtro "Unificados".
7. **Dashboard y métricas**: definir cómo se cuenta un chat unificado.

## Pendiente de decidir

- **Historial visible para el paciente**: ¿en el Webchat ve también lo que escribió por WhatsApp, o solo el operador?
- **Dispositivo compartido**: si el navegador tiene la sesión de otra persona, la fusión uniría a dos personas. ¿Se fusiona directo o se le pregunta al paciente antes ("¿Querés continuar tu conversación anterior?")?
- **Métricas**: ¿un chat unificado cuenta como WhatsApp, como Webchat o como una categoría propia?
- **Frecuencia del enlace automático** cuando el paciente escribe por WhatsApp en un chat unificado.

## Requisito previo: ambiente de prueba

Hoy no hay forma segura de probar: `phpunit.xml` no tiene base de prueba configurada, así que los tests usarían la base de producción. Antes de implementar las etapas 4 y 5 hace falta una copia de la base y, idealmente, un número de WhatsApp de prueba.

## Para más adelante

- **Alertas por WhatsApp**: si el paciente no vio la respuesta del Webchat en X minutos y no tiene notificaciones push, avisarle por WhatsApp sin contenido, con el enlace. Fuera de las 24 h requiere plantilla aprobada.
