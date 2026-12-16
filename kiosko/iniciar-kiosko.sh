#!/usr/bin/env bash
# El Halcon Sorteos - navegador del kiosco en pantalla completa (Linux Mint).
#
# Lo lanza la sesión gráfica al iniciar (ver instalar-kiosko.sh). Espera a que la app responda, abre
# Chrome/Chromium en modo kiosco y lo vuelve a abrir si se cierra. Usa un perfil propio
# (~/.config/el-halcon-kiosko): no toca el Chrome de todos los días del usuario.
#
# Para salir del kiosco (mantenimiento): Ctrl+Alt+T abre una terminal y ahí
#   pkill -f iniciar-kiosko.sh; pkill -f el-halcon-kiosko
#
# Uso: iniciar-kiosko.sh [URL]   (por defecto https://localhost:4200; la TV de turnos:
#      https://localhost:4200/#/pantalla). También se puede pasar en KIOSKO_URL.

set -uo pipefail

URL="${1:-${KIOSKO_URL:-https://localhost:4200}}"
BASE="${URL%%#*}"
BASE="${BASE%/}"
PERFIL="$HOME/.config/el-halcon-kiosko"
LOG="$HOME/.cache/el-halcon-kiosko.log"
mkdir -p "$PERFIL" "$(dirname "$LOG")"
exec >>"$LOG" 2>&1
echo "=== $(date '+%F %T') iniciando kiosco en $URL"

NAVEGADOR=""
for b in google-chrome google-chrome-stable chromium chromium-browser; do
  if command -v "$b" >/dev/null; then NAVEGADOR="$b"; break; fi
done
if [[ -z "$NAVEGADOR" ]]; then
  echo "No hay Chrome ni Chromium instalado."
  exit 1
fi

# Pantalla siempre encendida (además de lo que deja configurado instalar-kiosko.sh).
if command -v xset >/dev/null; then
  xset s off; xset s noblank; xset -dpms
fi

# Espera a la app: al prender la PC, pm2 y MySQL pueden tardar más que la sesión gráfica.
# -k solo para este chequeo de "¿ya responde?": no se manda ningún dato.
for _ in $(seq 1 150); do
  curl -fsk -o /dev/null --max-time 2 "$BASE/api/health" && break
  sleep 2
done

# Tras un apagado brusco Chrome muestra "¿Restaurar páginas?": se marca la salida como normal.
limpiar_salida() {
  local prefs="$PERFIL/Default/Preferences"
  [[ -f "$prefs" ]] || return 0
  sed -i 's/"exited_cleanly":false/"exited_cleanly":true/; s/"exit_type":"[^"]*"/"exit_type":"Normal"/' "$prefs"
}

while true; do
  limpiar_salida
  "$NAVEGADOR" \
    --kiosk "$URL" \
    --user-data-dir="$PERFIL" \
    --no-first-run \
    --no-default-browser-check \
    --noerrdialogs \
    --disable-infobars \
    --disable-session-crashed-bubble \
    --disable-features=Translate,TranslateUI \
    --overscroll-history-navigation=0 \
    --disable-pinch \
    --password-store=basic \
    --autoplay-policy=no-user-gesture-required \
    --check-for-update-interval=31536000
  echo "$(date '+%F %T') el navegador se cerró (código $?); se vuelve a abrir"
  sleep 3
done
