#!/usr/bin/env bash
# Corrige los servicios systemd de chatboot. No toca Docker.
# Uso: sudo bash deploy/activar-servicios.sh
set -euo pipefail
[ "$EUID" -eq 0 ] || { echo "Ejecutar con sudo"; exit 1; }
cd /datos/chatboot/html
MEDIA=/Archivos/chatboot/imagenes

echo "== Comprobaciones previas (si fallan, no se cambia nada)"
sudo -u www-data env MEDIA_ROOT="$MEDIA" php artisan schedule:list >/dev/null
sudo -u www-data test -w storage/logs/laravel.log
sudo -u www-data test -w "$MEDIA"

echo "== Respaldo y borrado de push atrasados"
sudo -u hospital php deploy/purgar-push-atrasados.php --apply

echo "== Configuración de los servicios"
for s in scheduler campaign-worker; do
  d=/etc/systemd/system/chatboot-$s.service.d
  mkdir -p "$d"
  printf '[Service]\nUser=www-data\nGroup=www-data\nEnvironment=MEDIA_ROOT=%s\n' "$MEDIA" > "$d/override.conf"
done
printf 'ExecStart=\nExecStart=/usr/bin/php artisan queue:work database --queue=campaigns,default --sleep=3 --tries=3 --timeout=60 --max-time=3600 --no-interaction\n' \
  >> /etc/systemd/system/chatboot-campaign-worker.service.d/override.conf

systemctl daemon-reload
systemctl restart chatboot-scheduler chatboot-campaign-worker
sleep 3
systemctl is-active chatboot-scheduler chatboot-campaign-worker
echo "Listo. Para volver atrás: borrar las carpetas *.service.d, daemon-reload y restart."
