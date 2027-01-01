#!/usr/bin/env bash
# Revisa el worktree antes de commitear (solo lectura: no modifica nada).
#
# Uso:  bash .claude/skills/huni-chat-convenciones/scripts/revisar-diff.sh [--staged | --commit REF]
#   (sin opción)  cambios sin commitear + archivos nuevos
#   --staged      solo lo que está en el área de preparación (git add)
#   --commit REF  revisa los cambios de un commit ya hecho (no revisa la sintaxis)
#
# Revisa: archivos ajenos, hardcodeos, constantes, código repetido y sintaxis PHP.
# Códigos de salida: 0 sin errores (puede haber avisos), 1 con errores, 2 si no corre en un repo.
# Nunca imprime el valor de algo que parezca un secreto: solo archivo y línea.

set -u

cd "$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "No es un repositorio git."; exit 2; }

MODE=all
REF=""
case "${1:-}" in
    --staged) MODE=staged ;;
    --commit) MODE=commit; REF="${2:-HEAD}" ;;
esac

ERR=0
WARN=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

err()  { echo "  ERROR  $*"; ERR=$((ERR + 1)); }
warn() { echo "  AVISO  $*"; WARN=$((WARN + 1)); }
ok()   { echo "  ok     $*"; }

# ---------------------------------------------------------------- archivos
if [ "$MODE" = commit ]; then
    git diff "$REF^" "$REF" --name-only --diff-filter=ACMR > "$TMP/files"
elif [ "$MODE" = staged ]; then
    git diff --cached --name-only --diff-filter=ACMR > "$TMP/files"
else
    { git diff HEAD --name-only --diff-filter=ACMR; git ls-files --others --exclude-standard; } | sort -u > "$TMP/files"
fi

# ------------------------------------------------- líneas agregadas (archivo:línea:texto)
: > "$TMP/added"
if [ "$MODE" = commit ]; then DIFF=(git diff "$REF^" "$REF" -U0 --no-color --diff-filter=ACMR)
elif [ "$MODE" = staged ]; then DIFF=(git diff --cached -U0 --no-color --diff-filter=ACMR)
else DIFF=(git diff HEAD -U0 --no-color --diff-filter=ACMR); fi
"${DIFF[@]}" -- . | awk '
    /^\+\+\+ /{ f = ($0 ~ /\/dev\/null/) ? "" : substr($0, 7); next }
    /^@@/{ match($0, /\+[0-9]+/); n = substr($0, RSTART + 1, RLENGTH - 1) + 0; next }
    /^\+/{ if (f != "") print f ":" n ":" substr($0, 2); n++ }
' >> "$TMP/added"
if [ "$MODE" = all ]; then
    git ls-files --others --exclude-standard | while IFS= read -r f; do
        [ -f "$f" ] && awk -v f="$f" '{ print f ":" NR ":" $0 }' "$f" >> "$TMP/added"
    done
fi

# Solo código (se excluyen documentos, pruebas y migraciones del análisis de hardcodeos).
grep -E '^[^:]+\.(php|tsx?|jsx?):' "$TMP/added" \
    | grep -vE '^(docs/|tests/|database/migrations/|\.claude/|node_modules/)' > "$TMP/code" || true

echo "Revisión del worktree ($MODE): $(wc -l < "$TMP/files" | tr -d ' ') archivos"
echo

# ------------------------------------------------------------- 1. archivos ajenos
echo "1) Archivos ajenos"
ROOT_OK=" README.md CLAUDE.md composer.json composer.lock package.json package-lock.json vite.config.js vitest.config.ts tailwind.config.js postcss.config.js tsconfig.json jsconfig.json components.json phpunit.xml .gitignore .env.example artisan mosquitto.conf "
DIR_OK=" app bootstrap config database deploy docs lang public resources routes shadcn storage tests .claude "
BAD=0
while IFS= read -r f; do
    [ -z "$f" ] && continue
    base="$(basename "$f")"
    if [ -f "$f" ] && [ ! -s "$f" ] && [ "$base" != ".gitkeep" ]; then err "archivo vacío: $f"; BAD=1; fi
    case "$base" in
        .env|.env.*) [ "$base" != ".env.example" ] && { err "archivo de entorno: $f"; BAD=1; } ;;
    esac
    case "$f" in
        *.csv|*.sql|*.sql.gz|*.gz|*.zip|*.log|*.bak|*.tmp|*.orig|*.rej|*.swp) warn "tipo de archivo que no suele ir al repositorio: $f"; BAD=1 ;;
    esac
    case "$base" in
        *"("*|*")"*|*" "*) warn "nombre de archivo raro: $f"; BAD=1 ;;
    esac
    case "$f" in
        */*) top="${f%%/*}"; case "$DIR_OK" in *" $top "*) ;; *) warn "carpeta inesperada en el nivel raíz: $f"; BAD=1 ;; esac ;;
        *)   case "$ROOT_OK" in *" $f "*) ;; *) warn "archivo suelto en la raíz: $f"; BAD=1 ;; esac ;;
    esac
done < "$TMP/files"
[ "$BAD" = 0 ] && ok "todos los archivos parecen de la tarea"
echo

# ------------------------------------------------------------------ 2. hardcodeos
echo "2) Hardcodeos"
H=0

# env() fuera de config/
ENVHITS="$(grep -E '^(app|routes)/[^:]+\.php:[0-9]+:.*\benv\(' "$TMP/code" | cut -d: -f1,2)"
if [ -n "$ENVHITS" ]; then
    while IFS= read -r h; do err "env() fuera de config/: $h  (usar config('...'))"; done <<< "$ENVHITS"; H=1
fi

# Posibles secretos (no se muestra el valor). Se excluye lang/: son etiquetas de pantalla, no valores.
SECRETS="$(grep -iE "(password|passwd|secret|token|api[_-]?key|apikey|authorization)['\"]?[[:space:]]*(=>|=|:)[[:space:]]*['\"][^'\"\$]{8,}['\"]" "$TMP/code" \
    | grep -vE '\b(env|config)\(' | grep -vE "(placeholder|label|title|description|type|name)['\"]?[[:space:]]*[=:]" \
    | grep -vE '^lang/' | cut -d: -f1,2)"
if [ -n "$SECRETS" ]; then
    while IFS= read -r h; do err "posible secreto escrito en el código (valor oculto): $h"; done <<< "$SECRETS"; H=1
fi

# IPs fijas
IPS="$(grep -E '[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}' "$TMP/code" | grep -vE '(127\.0\.0\.1|0\.0\.0\.0)' | cut -d: -f1,2)"
if [ -n "$IPS" ]; then
    while IFS= read -r h; do warn "dirección IP escrita en el código: $h  (mover a config)"; done <<< "$IPS"; H=1
fi

# URL de la API de WhatsApp armada a mano
GRAPH="$(grep -E 'graph\.facebook\.com' "$TMP/code" | grep -v '^app/Services/WhatsAppCloudClient\.php:' | cut -d: -f1,2)"
if [ -n "$GRAPH" ]; then
    while IFS= read -r h; do warn "URL de Graph API escrita a mano: $h  (usar config('whatsapp.graph_version') o el cliente único)"; done <<< "$GRAPH"; H=1
fi
[ "$H" = 0 ] && ok "sin hardcodeos evidentes"
echo

# ------------------------------------------------------------ 3. enums y constantes
echo "3) Constantes de estado"
C=0
LIT="$(grep -E '^app/[^:]+\.php:' "$TMP/code" | grep -v '^app/Models/\(Chat\|Message\)\.php' \
    | grep -E "['\"](pending_assignment|assigned|archived)['\"]|['\"]attention_status['\"],[[:space:]]*['\"][a-z_]+['\"]|['\"]status['\"],[[:space:]]*['\"](open|closed)['\"]" | cut -d: -f1,2)"
if [ -n "$LIT" ]; then
    while IFS= read -r h; do warn "estado escrito a mano: $h  (usar Chat::STATUS_* / Chat::ATTENTION_*)"; done <<< "$LIT"; C=1
fi
[ "$C" = 0 ] && ok "los estados usan constantes"
echo

# ------------------------------------------------------------------------- 4. DRY
echo "4) Código repetido"
D=0
MQ="$(grep -E '^app/[^:]+\.php:[0-9]+:.*new MqttClient' "$TMP/code" | grep -v '^app/Services/MqttPublisher\.php:' | cut -d: -f1,2)"
if [ -n "$MQ" ]; then
    while IFS= read -r h; do warn "conexión MQTT armada a mano: $h  (usar App\Services\MqttPublisher)"; done <<< "$MQ"; D=1
fi
# Líneas largas que se repiten 3 veces o más dentro de lo agregado
awk -F: '{ f=$1; l=$2; $1=""; $2=""; t=$0; gsub(/^[ \t:]+|[ \t]+$/, "", t);
          if (length(t) >= 50 && t !~ /^(\/\/|\*|#|\/\*)/ && t !~ /^[])}; ,]+$/) { c[t]++; if (!(t in first)) first[t]=f ":" l } }
     END { for (t in c) if (c[t] >= 3) printf "%d\t%s\t%s\n", c[t], first[t], substr(t, 1, 70) }' "$TMP/code" \
    | sort -rn | while IFS=$'\t' read -r n where txt; do echo "  AVISO  línea repetida $n veces (primera en $where): $txt"; done > "$TMP/dups"
if [ -s "$TMP/dups" ]; then cat "$TMP/dups"; WARN=$((WARN + $(wc -l < "$TMP/dups"))); D=1; fi
[ "$D" = 0 ] && ok "sin repeticiones evidentes"
echo

# --------------------------------------------------------------------- 5. sintaxis
echo "5) Sintaxis PHP"
PHPFILES="$(grep -E '\.php$' "$TMP/files" | while IFS= read -r f; do [ -f "$f" ] && echo "$f"; done)"
if [ "$MODE" = commit ]; then
    ok "no se revisa en modo commit"
elif [ -z "$PHPFILES" ]; then
    ok "no hay archivos PHP"
elif command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' 2>/dev/null | grep -qx 'chatboot-ap-1'; then
    L=0
    while IFS= read -r f; do
        if ! docker exec -i chatboot-ap-1 php -l < "$f" >/dev/null 2>&1; then err "error de sintaxis: $f"; L=1; fi
    done <<< "$PHPFILES"
    [ "$L" = 0 ] && ok "$(echo "$PHPFILES" | wc -l | tr -d ' ') archivos PHP sin errores"
else
    warn "no se pudo revisar la sintaxis (contenedor chatboot-ap-1 no disponible)"
fi
echo

# ------------------------------------------------------------------ 6. recordatorios
echo "6) Recordatorios"
R=0
if grep -qE '^database/migrations/' "$TMP/files"; then warn "hay una migración: backup verificado de la base ANTES de correrla"; R=1; fi
if grep -qE '^resources/js/' "$TMP/files"; then
    echo "  nota   hay cambios de frontend: correr npm run build"
    if grep -qE '^resources/js/(Pages|Components|Layouts)/' "$TMP/files" && ! grep -qx 'resources/js/lib/changelog.ts' "$TMP/files"; then
        warn "cambió una pantalla y no hay entrada nueva en resources/js/lib/changelog.ts (¿es visible para operadores?)"; R=1
    fi
fi
if grep -qE '^app/Console/Commands/|^app/Console/Kernel.php' "$TMP/files"; then warn "tarea o comando programado: verificar con --dry-run antes (el scheduler usa el código del disco)"; R=1; fi
[ "$R" = 0 ] && ok "sin recordatorios pendientes"
echo

echo "Resultado: $ERR error(es), $WARN aviso(s)."
[ "$ERR" -gt 0 ] && exit 1
exit 0
