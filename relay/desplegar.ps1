# Despliega el relay de la pantalla pública en el servidor (ssh el-halcon): compila el back y el
# front en esta PC, sube el paquete a /srv/turnos/app y reconstruye el contenedor el-halcon-turnos.
# No toca la clave (/srv/turnos/.env) ni las promociones (/srv/turnos/promociones).
#
#   .\relay\desplegar.ps1            (desde la raíz del repo del back)
#   .\relay\desplegar.ps1 -Servidor otro-host-ssh
param([string]$Servidor = 'el-halcon')

$ErrorActionPreference = 'Stop'
$back = Split-Path -Parent $PSScriptRoot
$front = Join-Path (Split-Path -Parent $back) 'el-halcon-sorteos-front'
$ssh = 'C:\Windows\System32\OpenSSH\ssh.exe'
$scp = 'C:\Windows\System32\OpenSSH\scp.exe'

# Cada paso vale por su código de salida: en Windows PowerShell 5.1, con 'Stop', cualquier línea que
# un programa escriba por stderr (como los avisos del build del front) cortaría el script.
function Invoke-Paso([string]$titulo, [scriptblock]$accion) {
    Write-Host "==> $titulo" -ForegroundColor Cyan
    $global:LASTEXITCODE = 0
    $ErrorActionPreference = 'Continue'
    & $accion 2>&1 | ForEach-Object {
        if ($_ -is [System.Management.Automation.ErrorRecord]) { $_.Exception.Message } else { $_ }
    }
    $ErrorActionPreference = 'Stop'
    if ($LASTEXITCODE -ne 0) { throw "Falló: $titulo (código $LASTEXITCODE)" }
}

Invoke-Paso 'Compilando el back' { Push-Location $back; try { npm run -s build } finally { Pop-Location } }
Invoke-Paso 'Compilando el front' { Push-Location $front; try { npx ng build --configuration production } finally { Pop-Location } }

$tmp = Join-Path ([IO.Path]::GetTempPath()) "el-halcon-relay-$PID"
$paquete = "$tmp.tar.gz"
Remove-Item -Recurse -Force $tmp, $paquete -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$tmp\audios" | Out-Null
Copy-Item "$PSScriptRoot\Dockerfile", "$PSScriptRoot\compose.yaml", "$PSScriptRoot\package.json", "$PSScriptRoot\package-lock.json" $tmp
Copy-Item -Recurse "$back\dist" "$tmp\dist"
Copy-Item -Recurse "$front\dist\el-halcon-sorteos-front\browser" "$tmp\front"
Copy-Item -Recurse "$back\audios\tickets" "$tmp\audios\tickets"
Copy-Item -Recurse "$back\audios\efectos" "$tmp\audios\efectos"

Invoke-Paso 'Empaquetando' { tar -czf $paquete -C $tmp . }
Invoke-Paso "Subiendo a $Servidor" { & $scp -q $paquete "${Servidor}:/tmp/el-halcon-relay.tar.gz" }

$remoto = @'
set -euo pipefail
test -f /srv/turnos/.env || { echo "Falta /srv/turnos/.env (RELAY_CLAVE): ver DESPLIEGUE.md" >&2; exit 1; }
mkdir -p /srv/turnos/app /srv/turnos/promociones
# Promociones legibles para el contenedor (usuario node, uid 1000), también lo que se copie después.
chmod 755 /srv/turnos/promociones
setfacl -m u:1000:rX /srv/turnos/promociones
setfacl -d -m u:1000:rX /srv/turnos/promociones
find /srv/turnos/app -mindepth 1 -delete
# El tar de Windows guarda todo como 777: permisos explícitos. Lectura para todos (el contenedor corre
# como el usuario node, y la umask del servidor es 027), escritura solo para root.
tar --no-same-owner -xzf /tmp/el-halcon-relay.tar.gz -C /srv/turnos/app
chmod -R u=rwX,go=rX /srv/turnos/app
rm -f /tmp/el-halcon-relay.tar.gz
cd /srv/turnos/app
docker compose up -d --build
docker image prune -f >/dev/null
for i in $(seq 1 20); do
  curl -fs http://127.0.0.1:3002/api/health >/dev/null && { echo "Relay en marcha"; exit 0; }
  sleep 1
done
echo "El relay no responde: docker compose -f /srv/turnos/app/compose.yaml logs" >&2
exit 1
'@
Invoke-Paso 'Reconstruyendo el contenedor' { $remoto -replace "`r", '' | & $ssh $Servidor 'bash -s' }

Remove-Item -Recurse -Force $tmp, $paquete
Write-Host 'Listo: https://turnos.el-halcon.com.py' -ForegroundColor Green
