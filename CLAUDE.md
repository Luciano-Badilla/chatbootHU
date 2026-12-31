# HUni Chat

Chatbot de WhatsApp y Webchat del Hospital Universitario (Laravel 10 + React/Inertia + MySQL + MQTT).
Sitio: https://uni.hospital.uncu.edu.ar. Se responde en español (rioplatense).

## Es PRODUCCIÓN

Este servidor atiende pacientes y operadores reales. El PHP se ejecuta en vivo apenas se guarda el archivo; el frontend necesita `npm run build`.

**Nunca, sin autorización expresa del usuario:**
- Correr tests (`php artisan test`, `phpunit`) en este servidor. `phpunit.xml` fuerza sqlite en memoria y `tests/CreatesApplication.php` aborta si la base no es de pruebas, pero la garantía todavía no está probada y 4 migraciones son solo de MySQL (no corren en sqlite). Las pruebas se corren en un entorno aislado (clon fuera de este servidor).
- Modificar o borrar datos. Las consultas a la base son solo de lectura.
- Correr migraciones sin un backup verificado antes.
- Commitear o pushear. Este servidor no puede pushear (sin credenciales de GitHub): lo hace el usuario desde VS Code.
- Reiniciar el scheduler o los workers.
- Imprimir datos de pacientes (DNI, teléfono, nombre) ni credenciales. Mostrar solo nombres de campo, conteos o "tiene valor: sí/no", y filtrar los logs antes de mostrarlos.

## Cómo se trabaja

- **Cambios grandes:** primero una propuesta (qué cambia, riesgo, cómo se verifica) y se espera la aprobación.
- **Todo comportamiento automático nuevo** (tarea programada, archivado, envío a pacientes) se verifica primero con `--dry-run` y se entrega apagado o acotado: el scheduler usa el código del disco al instante.
- **Un tema por commit.** Mensajes en español con prefijo (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`).
- **Frontend visible para operadores o administradores:** una entrada ARRIBA en `resources/js/lib/changelog.ts` (id nuevo, texto sin términos técnicos) y `npm run build` al terminar.
- **Antes de commitear:** `bash .claude/skills/huni-chat-convenciones/scripts/revisar-diff.sh`.

## Servidor y comandos

- App: contenedor `chatboot-ap-1` (Apache + PHP 8.2), código en `/datos/chatboot/html` ↔ `/var/www/html`.
- Base: contenedor `mysql-8`, base `chatboot`.
- Scheduler y worker son **servicios de systemd**, no contenedores. No levantar el overlay Docker del README.
- `artisan` siempre como `www-data`, nunca como root (el root crea directorios de caché que Apache no puede escribir):
  `docker exec -u www-data -e HOME=/tmp chatboot-ap-1 php artisan <comando>`
- Backups de la base: `/Archivos/chatboot/backups/` (`mysqldump` comprimido y verificado con `gzip -t`).
- El log es `storage/logs/laravel.log` (archivo único, sin rotación).

## Convenciones del código

El detalle está en la skill `huni-chat-convenciones`. Lo esencial:
- `env()` solo dentro de `config/`; el resto usa `config('archivo.clave')`.
- Sin secretos, claves, límites ni textos sueltos en el código.
- Estados y subtipos con las constantes de `Chat` y `Message`, no con texto escrito a mano.
- Cada cosa definida una sola vez (DRY). Controladores delgados: la lógica va en `app/Services/`.
- Para MQTT, WhatsApp y Alephoo se usa el cliente único cuando exista (ver `referencias/` de la skill).

## Documentos

- `docs/plan-de-testeo-refactor.md`: plan de testeo del reordenamiento del proyecto.
- `docs/unificacion-whatsapp-webchat.md`: diseño de la unificación de canales (sin implementar).
- `docs/alephoo-consulta-paciente.md`, `docs/web-push.md`.
