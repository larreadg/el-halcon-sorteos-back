#!/usr/bin/env bash
# El Halcon Sorteos - deja la PC lista como kiosco (Linux Mint, Cinnamon).
#
# Correr UNA vez, con el usuario del escritorio (no root), desde una sesión gráfica:
#   ./kiosko/instalar-kiosko.sh            # instala (kiosco: Sacar turno / Sorteo)
#   ./kiosko/instalar-kiosko.sh --pantalla # instala la TV de turnos (#/pantalla), con sonido
#   ./kiosko/instalar-kiosko.sh --quitar   # deja la PC como antes (arranque normal)
#
# Hace:
#   - registra iniciar-kiosko.sh en "Aplicaciones al inicio" (~/.config/autostart);
#   - apaga protector de pantalla, bloqueo, apagado de pantalla y suspensión;
#   - le indica cómo activar el inicio de sesión automático (eso necesita sudo).

set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AUTOSTART="$HOME/.config/autostart/el-halcon-kiosko.desktop"

if [[ $EUID -eq 0 ]]; then
  echo "Correlo con el usuario del escritorio, no como root."
  exit 1
fi

URL="https://localhost:4200"
[[ "${1:-}" == "--pantalla" ]] && URL="https://localhost:4200/#/pantalla"

if [[ "${1:-}" == "--quitar" ]]; then
  rm -f "$AUTOSTART"
  echo "Kiosco quitado del inicio. Reiniciá la sesión para volver al escritorio normal."
  exit 0
fi

if ! command -v google-chrome >/dev/null && ! command -v google-chrome-stable >/dev/null \
  && ! command -v chromium >/dev/null && ! command -v chromium-browser >/dev/null; then
  echo "No hay Chrome ni Chromium. Instalá Chrome desde https://www.google.com/chrome (paquete .deb)."
  exit 1
fi

# Git ya lo trae ejecutable; si /var/app es de root, este usuario no puede cambiarle permisos (ni hace falta).
if [[ ! -x "$DIR/iniciar-kiosko.sh" ]]; then
  chmod +x "$DIR/iniciar-kiosko.sh" 2>/dev/null || {
    echo "iniciar-kiosko.sh no es ejecutable y no puedo cambiarlo. Como root: chmod +x $DIR/iniciar-kiosko.sh"
    exit 1
  }
fi
mkdir -p "$(dirname "$AUTOSTART")"
cat >"$AUTOSTART" <<EOF
[Desktop Entry]
Type=Application
Name=El Halcon Kiosco
Comment=Navegador del kiosco en pantalla completa
Exec="$DIR/iniciar-kiosko.sh" "$URL"
X-GNOME-Autostart-enabled=true
X-GNOME-Autostart-Delay=5
NoDisplay=false
Terminal=false
EOF
echo "✔ Inicio automático: $AUTOSTART ($URL)"

# Pantalla siempre encendida y sin bloqueo (Cinnamon). Cada clave se ignora si no existe.
poner() { gsettings set "$1" "$2" "$3" 2>/dev/null && echo "  $1 $2 = $3" || true; }
if command -v gsettings >/dev/null; then
  echo "✔ Pantalla siempre encendida:"
  poner org.cinnamon.desktop.screensaver lock-enabled false
  poner org.cinnamon.desktop.screensaver idle-activation-enabled false
  poner org.cinnamon.desktop.session idle-delay 0
  poner org.cinnamon.settings-daemon.plugins.power sleep-display-ac 0
  poner org.cinnamon.settings-daemon.plugins.power sleep-inactive-ac-timeout 0
  poner org.cinnamon.settings-daemon.plugins.power lock-on-suspend false
  poner org.cinnamon.desktop.notifications display-notifications false
fi

cat <<EOF

Falta (una sola vez, necesita sudo): que la PC entre sola al escritorio al prenderse.
  Menú → Ventana de inicio de sesión → Usuarios → "Inicio de sesión automático" → $USER

Probalo ya sin reiniciar:  $DIR/iniciar-kiosko.sh "$URL" &
Para salir del kiosco:      Ctrl+Alt+T y  pkill -f iniciar-kiosko.sh; pkill -f el-halcon-kiosko
EOF
