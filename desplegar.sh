#!/usr/bin/env bash
# El Halcon Sorteos - despliegue en la PC del kiosco (Linux Mint) con pm2.
#
#   ./desplegar.sh              trae main de los dos repos, compila, migra y (re)inicia
#   ./desplegar.sh --sin-git    lo mismo sin git pull (lo que ya está en las carpetas)
#
# Espera los dos repos como carpetas hermanas:
#   <raiz>/el-halcon-sorteos-back    (este repo)
#   <raiz>/el-halcon-sorteos-front
#   <raiz>/certs                     (lo crea este script con mkcert)
#   <raiz>/promociones               (fotos y videos de la pantalla de turnos; la crea este script)
#
# Primera instalación (Node, MySQL, mkcert, pm2, arranque con la PC): ver DESPLIEGUE.md.

set -euo pipefail

BACK="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(dirname "$BACK")"
FRONT="$RAIZ/el-halcon-sorteos-front"
CERTS="$RAIZ/certs"
PROMOCIONES="$RAIZ/promociones"
APP="el-halcon-sorteos"
PUERTO=4200 # el de ecosystem.config.cjs

CON_GIT=1
for arg in "$@"; do
  case "$arg" in
    --sin-git) CON_GIT=0 ;;
    -h|--help) sed -n '2,13p' "$0"; exit 0 ;;
    *) echo "Opción desconocida: $arg" >&2; exit 1 ;;
  esac
done

paso() { printf '\n\033[36m==> %s\033[0m\n' "$1"; }
ok()   { printf '    \033[32m%s\033[0m\n' "$1"; }
aviso(){ printf '    \033[33m%s\033[0m\n' "$1"; }
falla(){ printf '    \033[31m%s\033[0m\n' "$1" >&2; exit 1; }

# --- 1. Requisitos ------------------------------------------------------------------------------
paso "Verificando requisitos"
[[ -d "$FRONT" ]] || falla "No existe $FRONT (clonar el front al lado del back)."
[[ -f "$BACK/.env" ]] || falla "No existe $BACK/.env (copiar .env.example y completarlo, ver DESPLIEGUE.md)."

command -v node >/dev/null || falla "Node no está instalado (ver DESPLIEGUE.md)."
NODE_MAYOR="$(node -p 'process.versions.node.split(".")[0]')"
(( NODE_MAYOR >= 24 )) || falla "Node $(node -v): hace falta Node 24 o superior."
ok "Node $(node -v)"

command -v pm2 >/dev/null || falla "pm2 no está instalado: sudo npm install -g pm2"
ok "pm2 $(pm2 -v)"

command -v mkcert >/dev/null || falla "mkcert no está instalado: sudo apt install mkcert libnss3-tools && mkcert -install"
CAROOT="$(mkcert -CAROOT)"
[[ -f "$CAROOT/rootCA.pem" ]] || falla "La CA de mkcert no existe todavía: correr 'mkcert -install' una vez."
ok "mkcert (CA en $CAROOT)"

if command -v lp >/dev/null; then
  IMPRESORA="$(sed -n 's/^[[:space:]]*PRINTER_NAME[[:space:]]*=[[:space:]]*"\{0,1\}\([^"]*\)"\{0,1\}[[:space:]]*$/\1/p' "$BACK/.env" | tail -1)"
  IMPRESORA="${IMPRESORA:-FTX-TDR080UE}"
  if lpstat -p "$IMPRESORA" >/dev/null 2>&1; then ok "Impresora $IMPRESORA en CUPS"
  else aviso "CUPS no tiene la impresora '$IMPRESORA' (PRINTER_NAME del .env): no se van a imprimir tickets."; fi
else
  aviso "No está 'lp' (CUPS): no se van a imprimir tickets."
fi

# --- 2. Código ----------------------------------------------------------------------------------
if (( CON_GIT )); then
  paso "Trayendo main de los dos repos"
  for repo in "$BACK" "$FRONT"; do
    nombre="$(basename "$repo")"
    if ! git -C "$repo" diff --quiet || ! git -C "$repo" diff --cached --quiet; then
      falla "$nombre tiene cambios sin commitear: no se despliega encima de ellos."
    fi
    git -C "$repo" fetch --quiet origin
    git -C "$repo" checkout --quiet main
    git -C "$repo" pull --quiet --ff-only origin main
    ok "$nombre en $(git -C "$repo" log --oneline -1)"
  done
fi

# --- 3. Dependencias y compilación --------------------------------------------------------------
paso "Instalando dependencias y compilando"
(cd "$FRONT" && npm ci --no-audit --no-fund --loglevel=error && npx ng build --configuration production)
ok "Front compilado"
(cd "$BACK" && npm ci --no-audit --no-fund --loglevel=error && npm run build)
ok "Back compilado"

# --- 4. Base de datos ---------------------------------------------------------------------------
paso "Aplicando migraciones y parámetros"
(cd "$BACK" && npx prisma migrate deploy && npm run -s sistema:inicializar) \
  || falla "No se pudo migrar: revisar que MySQL esté levantado y DATABASE_URL en .env."
ok "Base al día"

# --- 5. Certificados ----------------------------------------------------------------------------
# Nombres fijos (servidor.pem) para que pm2 los encuentre siempre. Incluyen el nombre de la PC
# (<nombre>.local, por avahi, no cambia aunque cambie la IP) y las IPs actuales; si cambió alguna IP
# se rehacen. Los firma la CA de mkcert: las PCs que ya la instalaron no tienen que hacer nada.
paso "Certificados HTTPS"
mkdir -p "$CERTS"
NOMBRE="$(hostname)"
IPS="$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' | grep -v '^127\.' | sort -u | tr '\n' ' ' || true)"
NOMBRES="localhost 127.0.0.1 ::1 $NOMBRE $NOMBRE.local $IPS"
if [[ -f "$CERTS/servidor.pem" && -f "$CERTS/servidor-key.pem" && "$(cat "$CERTS/servidor.nombres" 2>/dev/null)" == "$NOMBRES" ]]; then
  ok "Vigentes para: $NOMBRES"
else
  # shellcheck disable=SC2086 # NOMBRES se separa en palabras a propósito
  mkcert -cert-file "$CERTS/servidor.pem" -key-file "$CERTS/servidor-key.pem" $NOMBRES >/dev/null 2>&1 \
    || falla "mkcert no pudo generar el certificado."
  chmod 600 "$CERTS/servidor-key.pem"
  echo "$NOMBRES" > "$CERTS/servidor.nombres"
  ok "Generados para: $NOMBRES"
  CERT_NUEVO=1
fi

# --- 6. pm2 -------------------------------------------------------------------------------------
paso "Iniciando con pm2"
mkdir -p "$PROMOCIONES"
cd "$BACK"
if pm2 describe "$APP" >/dev/null 2>&1; then
  # Con certificado nuevo hace falta reiniciar (el server lo lee al arrancar); si no, reload alcanza.
  if [[ -n "${CERT_NUEVO:-}" ]]; then pm2 restart ecosystem.config.cjs --update-env >/dev/null
  else pm2 reload ecosystem.config.cjs --update-env >/dev/null; fi
else
  pm2 start ecosystem.config.cjs >/dev/null
fi
pm2 save >/dev/null
ok "pm2: $APP corriendo (estado guardado para el próximo arranque)"

paso "Esperando a que responda"
for _ in $(seq 1 30); do
  if curl -fsS --cacert "$CAROOT/rootCA.pem" "https://localhost:$PUERTO/api/health" >/dev/null 2>&1; then
    ok "https://localhost:$PUERTO/api/health OK"
    RESPONDE=1
    break
  fi
  sleep 1
done
if [[ -z "${RESPONDE:-}" ]]; then
  pm2 logs "$APP" --lines 30 --nostream || true
  falla "La app no respondió en 30 s (arriba, los últimos logs)."
fi

if ! systemctl list-unit-files 2>/dev/null | grep -q "^pm2-$USER\.service"; then
  aviso "pm2 todavía no arranca solo con la PC. Una sola vez: pm2 startup systemd  (y correr el sudo que imprime)"
fi

printf '\n\033[35m  Listo.\033[0m\n'
echo "    Kiosco:          https://localhost:$PUERTO"
echo "    Desde la red:    https://$NOMBRE.local:$PUERTO   (o con la IP: $IPS)"
echo "    Atender turnos:  https://$NOMBRE.local:$PUERTO/#/turnos/atender"
echo "    Pantalla:        https://$NOMBRE.local:$PUERTO/#/pantalla   (promociones en $PROMOCIONES)"
echo "    Logs:            pm2 logs $APP"
echo "    CA para las PCs: $CAROOT/rootCA.pem"
