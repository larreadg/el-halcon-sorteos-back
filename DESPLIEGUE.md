# Despliegue en el kiosco (Linux Mint + pm2)

En producción la app es **un solo proceso de Node** administrado por pm2: este back sirve el front
compilado y la API por HTTPS en el puerto **4200**. No corre `ng serve` ni `tsx`.

```
https://<nombre-de-la-pc>.local:4200   ← kiosco y PCs de la red
   ├── /        front compilado (el-halcon-sorteos-front/dist/.../browser)
   └── /api/... API
```

- `ecosystem.config.cjs`: cómo lo corre pm2 (puerto, rutas del front y de los certificados).
- `desplegar.sh`: trae `main`, compila, migra, genera los certificados y (re)inicia.
- `.env`: secretos, base e impresora. Lo que define `ecosystem.config.cjs` gana sobre el `.env`.

## Primera instalación

Una sola vez, en la PC del kiosco, con el usuario que va a correr la app (no root).

### 1. Node 24

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs git
node -v   # v24.x
```

### 2. MySQL

La versión tiene que ser **MySQL 8.0.16 o superior** (`mysql --version`). Si en realidad es MariaDB,
tiene que ser **10.6 o superior** (usa `FOR UPDATE SKIP LOCKED`).

Crear la base y un usuario propio (no usar root):

```sql
CREATE DATABASE el_halcon_sorteos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'sorteos_app'@'localhost' IDENTIFIED BY '<clave>';
GRANT ALL PRIVILEGES ON el_halcon_sorteos.* TO 'sorteos_app'@'localhost';
```

Si MySQL no arranca solo con la PC: `sudo systemctl enable --now mysql`.

### 3. Código

Los dos repos, uno al lado del otro:

```bash
mkdir -p ~/el-halcon && cd ~/el-halcon
git clone https://github.com/larreadg/el-halcon-sorteos-back.git
git clone https://github.com/larreadg/el-halcon-sorteos-front.git
cd el-halcon-sorteos-back
cp .env.example .env
nano .env
```

En el `.env` completar `DATABASE_URL` (con la clave del paso 2), `WS_PERSONAS_USER`,
`WS_PERSONAS_USER_PW` y `PRINTER_NAME` (el nombre de la cola en CUPS: `lpstat -p`). `PORT`, `HOST`,
`NODE_ENV` y `CORS_ORIGIN` no importan en producción: los fija `ecosystem.config.cjs`.

### 4. Certificados (mkcert)

```bash
sudo apt install -y mkcert libnss3-tools
mkcert -install
```

`desplegar.sh` genera el certificado del servidor con esta CA. Para que las **otras PCs** no muestren
la advertencia, instalarles la CA (`$(mkcert -CAROOT)/rootCA.pem`, copiarla por USB o la red):

- Windows: renombrar a `rootCA.crt`, doble clic → Instalar certificado → Usuario actual → Colocar
  todos los certificados en el siguiente almacén → *Entidades de certificación raíz de confianza*.
  Reiniciar el navegador.
- Linux: `sudo cp rootCA.pem /usr/local/share/ca-certificates/el-halcon.crt && sudo update-ca-certificates`
  (Chrome/Firefox: además importarla en su configuración de certificados).
- Android: Ajustes → Seguridad → Cifrado y credenciales → Instalar un certificado → Certificado de CA.

Sin la CA instalada también funciona, aceptando la advertencia del navegador.

### 5. pm2 y primer despliegue

```bash
sudo npm install -g pm2
pm2 install pm2-logrotate        # rota los logs para que no llenen el disco
./desplegar.sh
pm2 startup systemd              # imprime un comando con sudo: copiarlo y correrlo
pm2 save
```

Desde ahí la app arranca sola al prender la PC (si MySQL tarda, pm2 reintenta).

### 6. Red

- Las PCs entran a `https://<nombre-de-la-pc>.local:4200` (el nombre lo muestra `hostname`). El
  `.local` lo resuelve avahi, que viene con Mint, y no cambia si cambia la IP. Si alguna PC no lo
  resuelve, usar la IP; conviene reservarla en el router (DHCP fijo) para que no cambie.
- Firewall: en Mint `ufw` viene apagado. Si está activo: `sudo ufw allow 4200/tcp`.

### 7. Datos del sistema anterior

Una sola vez, con la app recién instalada (base vacía): ver *Pasos de corte* en `MIGRACION.md`
(`npm run sqlite:migrar -- <el_halcon_sorteos.db>`). Después apagar el back PHP viejo.

### 8. Navegador del kiosco

Con el usuario del escritorio (no root), en una sesión gráfica:

```bash
./kiosko/instalar-kiosko.sh
```

- Registra `kiosko/iniciar-kiosko.sh` en *Aplicaciones al inicio*: espera a que la app responda, abre
  Chrome en pantalla completa en `https://localhost:4200` (perfil propio, sin carteles de "restaurar
  páginas") y lo vuelve a abrir si se cierra. Log: `~/.cache/el-halcon-kiosko.log`.
- Apaga protector de pantalla, bloqueo y suspensión.
- Falta a mano: *Ventana de inicio de sesión → Usuarios → Inicio de sesión automático* con ese usuario.
- El Chrome de ese usuario tiene que confiar en la CA de mkcert (paso 3).
- Salir para mantenimiento: `Ctrl+Alt+T` y `pkill -f iniciar-kiosko.sh; pkill -f el-halcon-kiosko`.
- Volver a la PC normal: `./kiosko/instalar-kiosko.sh --quitar`.

### 9. Pantalla de turnos (TV)

`https://<servidor>:4200/#/pantalla`: el turno que se está llamando, los anteriores del día y un
carrusel de promociones. Anuncia cada turno (y cada "Llamar nuevamente" desde la PC que atiende) con
su audio grabado.

- **TV conectada al servidor:** `./kiosko/instalar-kiosko.sh --pantalla` (en lugar del kiosco).
- **TV en otra PC Linux:** con el repo del back clonado ahí,
  `./kiosko/iniciar-kiosko.sh "https://<ip-del-servidor>:4200/#/pantalla"` (y su Chrome confiando en la CA).
- El script del kiosco abre Chrome con `--autoplay-policy=no-user-gesture-required`: sin eso, Chrome no
  reproduce sonido hasta que alguien toque la pantalla. En otro navegador, la pantalla muestra
  "Tocá para activar el sonido".
- **Promociones:** copiar fotos (jpg, png, webp, gif) y videos (mp4, webm) a `<raiz>/promociones`
  (`/var/app/promociones`; la crea `desplegar.sh`). Pasan en el orden de sus nombres: numerarlos
  (`1 guapo.webp`, `2 ...`). Cada foto queda 10 s; los videos, lo que duran, sin sonido. La pantalla
  relee la carpeta cada 5 minutos: no hace falta desplegar ni reiniciar.
- **Audios:** `audios/tickets/t_<n>.mp3` (A1 a A500) están en el repo. Un turno sin audio se dice con
  la voz del navegador. Para regenerarlos (otra voz, más números): `audios/generar.py`. Antes de cada
  anuncio suena `audios/efectos/timbre.mp3` (el timbre del sistema anterior).
- La pantalla se actualiza al instante (canal en vivo, `/api/turnos/pantalla/eventos`), sin consultar.

### 10. Pantalla pública (turnos.el-halcon.com.py)

Para una TV que no puede conectarse al servidor del local (por ejemplo, el navegador de una smart TV):
la misma pantalla, por internet, en `https://turnos.el-halcon.com.py`.

```
back del local ──PUT /api/estado (clave)──▶ relay (servidor de la ferretería) ──SSE──▶ TV
```

- **Relay:** contenedor `el-halcon-turnos` en el servidor de la ferretería (`ssh el-halcon`), en
  `127.0.0.1:3002` detrás de nginx (`/etc/nginx/conf.d/turnos.el-halcon.com.py.conf`, copia de
  `relay/nginx-turnos.conf`) y de Cloudflare (registro `turnos`, con proxy). Certificado de Let's
  Encrypt por DNS de Cloudflare: se renueva solo, como el del dominio. Código: `src/relay`. No tiene
  base: guarda en memoria el último estado y lo reenvía a las TV.
- **Desplegar o actualizar el relay** (desde la PC de desarrollo, con los dos repos al día):
  `.\relay\desplegar.ps1`. Compila back y front, sube el paquete a `/srv/turnos/app` y reconstruye el
  contenedor. No toca la clave ni las promociones.
- **Clave:** `/srv/turnos/.env` (`RELAY_CLAVE=...`, 600) en el servidor. La misma va en el `.env` del back
  del local, junto con la URL:
  ```
  RELAY_URL=https://turnos.el-halcon.com.py
  RELAY_CLAVE=<la de /srv/turnos/.env>
  ```
  y después `sudo pm2 restart el-halcon-sorteos`. Desde ahí, el local publica cada llamado al instante
  y, además, cada 30 s (así el relay se pone al día solo tras un reinicio o un corte de internet). Si
  internet se corta, el local sigue igual; la TV pública queda con el último turno hasta que vuelve.
- **Promociones de la pantalla pública:** en el servidor, `/srv/turnos/promociones` (mismas reglas que
  las del local), por ejemplo `scp "1 guapo.webp" el-halcon:/srv/turnos/promociones/`.
- **Sonido:** el navegador de una smart TV también bloquea el audio hasta que alguien toca la pantalla
  (OK en el control remoto), una vez cada vez que se abre.
- Estado: `curl https://turnos.el-halcon.com.py/api/health` (pantallas conectadas y cuándo llegó el
  último estado); logs: `docker logs el-halcon-turnos` en el servidor.

## Actualizar

```bash
cd ~/el-halcon/el-halcon-sorteos-back
./desplegar.sh
```

Trae `main` de los dos repos (se niega si hay cambios sin commitear), instala, compila, migra,
reinicia y verifica que `/api/health` responda. `./desplegar.sh --sin-git` hace lo mismo con lo que
ya está en las carpetas.

## Día a día

| Qué | Comando |
|---|---|
| Estado | `pm2 status` |
| Logs en vivo | `pm2 logs el-halcon-sorteos` |
| Reiniciar | `pm2 restart el-halcon-sorteos` |
| Detener | `pm2 stop el-halcon-sorteos` |
| Salud | `curl --cacert "$(mkcert -CAROOT)/rootCA.pem" https://localhost:4200/api/health` |
| Impresora | `lpstat -p` · `lpstat -o` (cola) |

Si cambió la IP de la PC, `./desplegar.sh --sin-git` rehace el certificado (con `.local` no hace falta).
