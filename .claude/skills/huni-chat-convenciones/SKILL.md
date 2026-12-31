---
name: huni-chat-convenciones
description: Convenciones y reglas de seguridad de HUni Chat (Laravel + React/Inertia, chatbot del Hospital Universitario, en PRODUCCIÓN). Usar al escribir, modificar o revisar código PHP o React de este proyecto, antes de commitear, antes de tocar la base de datos, o al ejecutar comandos en el servidor. Evita los errores que llevaron al plan de reestructuración: controladores gigantes, código repetido, env() fuera de config, textos y estados escritos a mano, archivos ajenos en el commit.
---

# HUni Chat: convenciones del proyecto

El sistema está **en producción**: un error afecta a pacientes y operadores reales. El código PHP del backend se ejecuta en vivo apenas se guarda el archivo; el frontend necesita `npm run build`.

Las reglas de abajo existen porque ya nos costaron caro. Cada una dice por qué.

## 1. Estructura del código

- **Un controlador recibe, valida y delega.** La lógica va en `app/Services/`. *Por qué:* `WhatsAppController` llegó a 6.607 líneas y 117 métodos, y hoy es lo más riesgoso de tocar.
- **Un método hace una cosa.** Si pasa de ~60 líneas, partirlo. *Por qué:* hay métodos de más de 400 líneas.
- **Cada cosa se define una sola vez (DRY).** Antes de escribir un bloque, buscar si ya existe uno igual y reutilizarlo. *Por qué:* hay 29 `new MqttClient` y unos 14 métodos `publish*` casi idénticos.
- **Servicios externos por su cliente único:** MQTT, WhatsApp (Graph API) y Alephoo no se llaman a mano con `Http::` ni `new MqttClient` desde un controlador. Ver [referencias/clientes-y-constantes.md](referencias/clientes-y-constantes.md) para saber cuáles ya existen y cuáles faltan.
- **Frontend:** un componente, una responsabilidad. Helpers compartidos (CSRF, formatos, `fetch`) en `resources/js/lib/`, no copiados en cada Page. *Por qué:* `BotFlowBuilder.tsx` tiene 8.473 líneas y el token CSRF se arma a mano en varios archivos.

## 2. Hardcodeos

Nada de valores fijos, claves, límites ni textos sueltos en el código.

- **`env()` solo dentro de `config/`.** El resto usa `config('archivo.clave')`. *Por qué:* con `config:cache`, `env()` fuera de `config/` devuelve `null` y se corta MQTT, WhatsApp y Alephoo.
- **Nunca un secreto en el código**, ni como valor por defecto. Van en `.env` y se documentan (sin valor) en `.env.example`. *Por qué:* hubo una key y una IP internas escritas como valor por defecto.
- **Textos, tiempos y límites** que alguien podría querer cambiar: constante con nombre, o ajuste en `system_settings`. No números sueltos como `120` o `5`.
- **Textos que ve el usuario** (mensajes al paciente): ajuste configurable con un valor por defecto en una constante.

## 3. Enums y constantes

- **Usar las constantes que ya existen** (`Chat::STATUS_OPEN`, `Chat::ATTENTION_PENDING_ASSIGNMENT`, `Message::SUBTYPE_OPERATOR`, …). Lista en [referencias/clientes-y-constantes.md](referencias/clientes-y-constantes.md).
- **Si falta una, crearla** en el modelo que corresponde, y usarla en el código que se toca.
- En código nuevo no escribir `'pending_assignment'`, `'archived'`, `'assigned'`, `'open'`, `'closed'`, `'system'` como texto suelto. *Por qué:* `'pending_assignment'` aparece 17 veces en 9 archivos y un error de tipeo no falla: simplemente no coincide.

## 4. Antes de commitear (lista de control)

Correr primero el script, que revisa los puntos 1 a 5 de forma automática y solo en lectura (`--staged` para lo ya preparado, `--commit REF` para un commit hecho):

```bash
bash .claude/skills/huni-chat-convenciones/scripts/revisar-diff.sh
```

Los ERROR hay que corregirlos; los AVISO hay que mirarlos y decidir. El script no reemplaza el criterio: la lista de abajo sigue siendo la guía.

1. **Archivos ajenos:** `git status`. Que entre solo lo de la tarea. Nada de archivos vacíos, CSV, logs, `.env`, copias ni pruebas sueltas. *Por qué:* se commitearon archivos vacíos con nombres como `connect()` y `name`, y CSV con datos.
2. **Hardcodeos:** revisar el diff buscando valores fijos, claves, límites y textos sueltos.
3. **Constantes:** que los estados y subtipos usen las constantes.
4. **DRY:** que lo nuevo no repita algo que ya existe.
5. **Sintaxis:** `php -l` en cada archivo PHP tocado.
6. **Frontend:** `npm run build` y, si el cambio es visible para operadores o administradores, una entrada **arriba** en `resources/js/lib/changelog.ts` con un id nuevo y texto sin términos técnicos.
7. **Un tema por commit.** Los commits terminan con la línea `Co-Authored-By` que corresponda.
8. **Solo se commitea o se pushea cuando el usuario lo pide.** Este servidor no puede pushear (no tiene credenciales de GitHub): el usuario lo hace desde VS Code.

## 5. Seguridad en producción

- **Backup antes de migrar** o de cualquier cambio de datos: `mysqldump` comprimido a `/Archivos/chatboot/backups/`, verificado con `gzip -t`. Sin backup no se corre una migración.
- **Consultas a la base: solo lectura**, salvo autorización expresa. No borrar ni modificar datos.
- **Nunca correr tests contra producción.** `phpunit.xml` no fuerza la base de pruebas todavía y varios tests usan `RefreshDatabase`: un `php artisan test` acá correría migraciones destructivas sobre la base real. Las pruebas se corren solo en un entorno aislado.
- **Todo comportamiento automático nuevo** (tareas programadas, archivados, envíos a pacientes) se verifica primero con `--dry-run` y se entrega apagado o acotado. *Por qué:* un archivado automático actuó sobre un chat real en cuanto se guardó el código, antes de poder probarlo.
- **`artisan` siempre como `www-data`:** `docker exec -u www-data -e HOME=/tmp chatboot-ap-1 …`. Como `root` crea directorios de caché que Apache no puede escribir y el limitador de peticiones empieza a fallar.
- **Datos de pacientes y credenciales no salen en pantalla:** ni DNIs, ni teléfonos, ni tokens, ni contraseñas. Imprimir solo nombres de campo, conteos o "tiene valor: sí/no". Filtrar los logs antes de mostrarlos.
- **Scheduler y workers** (servicios de systemd, no contenedores Docker) siguen con el código viejo hasta que se reinician. Reiniciarlos solo con autorización.
- **Reglas para el usuario:** antes de una acción difícil de revertir o que afecta a pacientes, confirmar primero.

## 6. Cómo trabajar los cambios grandes

1. Proponer primero (qué cambia, riesgo, cómo se verifica) y esperar la aprobación.
2. Verificar sin ejecutar tests en producción: comparar valores con `tinker` de solo lectura, `php -l`, `route:list`, y mirar el log y la web después de cada paso.
3. Una familia de cambios por commit, para poder revertirlos por separado.
4. Si algo falla, avisar de inmediato y contar qué se sabe y qué no.
