# El Halcón Sorteos — Backend

API del kiosco de sorteos: busca al cliente por cédula (registro de personas del MSPBS), completa sus
datos, registra la compra, calcula los cupones y los imprime en la térmica por CUPS. También entrega
turnos de atención (A1, A2, ...; la numeración vuelve a 1 cada día) y los imprime.
Repo hermano: `../el-halcon-sorteos-front` (Angular).

Stack y convenciones espejados de `factyble-gestion-back`.

## Stack

- TypeScript (strict) + Node 24, ESM (`"type": "module"`, imports relativos con `.js`)
- Express 5
- Prisma 7 con driver adapter `@prisma/adapter-mariadb` (el de Prisma para MySQL; CLI y cliente fijados en 7.x)
- MySQL 8.0.16 o superior (la base que ya tiene la PC del kiosco)
- Zod 4 (entrada y variables de entorno), pino (logs)

No agregar dependencias nuevas sin preguntar primero.

## Arquitectura: MVC por módulo

```
routes → controllers → services → models
src/
├── modules/<modulo>/<modulo>.{routes,controller,service,model,schema}.ts + __tests__/
├── middlewares/   validate, error-handler
├── errors/        AppError y subclases
├── lib/           prisma, logger, response, fechas, montos
├── config/env.ts  variables de entorno validadas con Zod
├── scripts/       inicializar.ts, migrar-sqlite.ts
├── routes.ts · app.ts · server.ts
```

- routes: endpoint + `validate`. controllers: `req` → service → respuesta (y DTO snake_case).
  services: reglas de negocio, sin `req`/`res`. models: queries Prisma con `select` explícito.
- Un módulo no importa internals de otro: solo su service.

## Contrato con el front (no romper)

El front llama a `/api/...` en su propio origen. Las rutas existen con y sin el prefijo `/api`:

- Desarrollo (`../iniciar.ps1`): `ng serve` por HTTPS en la red; su proxy (`proxy.conf.json`) reenvía
  `/api`, sin el prefijo, al back en `127.0.0.1:8000`.
- Producción (`DESPLIEGUE.md`, pm2): un solo proceso, este back, sirve el front compilado
  (`FRONT_DIST`) y `/api` por HTTPS (`HTTPS_CERT`/`HTTPS_KEY`) en el puerto 4200.

Rutas (sin el prefijo):

| Método | Ruta | Éxito |
|---|---|---|
| GET | `/health` | 200 |
| GET | `/ciudades` | 200 |
| GET | `/clientes/documento/:documento` | 200 · 404 no existe · 503 registro caído |
| PUT | `/clientes/:id` | 200 · 400 · 404 |
| POST | `/clientes/:id/cupones` | 201 · 400 (monto mínimo: el front muestra su aviso con este código) · 404 |
| POST | `/cupones/:id/imprimir` | 200 · 404 · 500 |
| POST | `/turnos/siguiente` `{ pc_id }` | 200 (`turno: null` si no hay pendientes) · 400 · 404 PC · 409 PC inactiva |
| GET | `/turnos/atencion?pc_id=` | 200 · 400 · 404 PC · 409 PC inactiva |
| GET | `/turnos/pcs` | 200 |
| POST | `/turnos/pcs` | 201 · 400 · 409 nombre duplicado |
| PUT | `/turnos/pcs/:id` | 200 · 400 · 404 · 409 nombre duplicado |
| DELETE | `/turnos/pcs/:id` | 200 · 404 · 409 ya atendió turnos (se desactiva en su lugar) |
| POST | `/turnos` | 201 (`impreso: false` si la impresora falló; el turno igual se entrega) |
| POST | `/turnos/nuevamente` `{ pc_id }` | 200 (`turno: null` si la PC no llamó ninguno hoy) · 400 · 404 PC · 409 PC inactiva |
| GET | `/turnos/pantalla` | 200 (últimos 8 anunciados hoy; `anuncio` y `ahora` en ms) |
| GET | `/turnos/pantalla/eventos` | Server-Sent Events: el mismo estado al conectarse y en cada llamado (sin envelope), `event: latido` cada 20 s |
| GET | `/medios/promociones` | 200 (archivos de `PROMOCIONES_DIR`) |
| GET | `/medios/promociones/<archivo>` · `/medios/audios/tickets/t_<n>.mp3` · `/medios/audios/efectos/timbre.mp3` | 200 · 404 |

- Envelope: `{ code, status: "success" | "fail" | "error", message, data }` (`src/lib/response.ts`).
- Datos inválidos → **400** (no 422).
- Campos en snake_case (`fecha_creacion`, `monto_compra`, `cantidad_cupon`, `cliente_id`); fechas
  `YYYY-MM-DD HH:mm:ss` en hora de Asunción; `monto_compra` como número.

## Pantalla pública (relay)

`src/relay`: servicio aparte (contenedor `el-halcon-turnos` en el servidor de la ferretería, detrás de
nginx y Cloudflare en `turnos.el-halcon.com.py`). Sin base ni `src/config/env.ts`: no importar nada que
los cargue (solo `src/lib/{sse,promociones,response,zod}`). El back del local le publica el estado de la
pantalla (`PUT /api/estado`, `Authorization: Bearer RELAY_CLAVE`; `src/modules/turno/turno.pantalla.ts`)
y el relay lo reenvía con las mismas rutas de pantalla y medios que el back. Despliegue:
`relay/desplegar.ps1` y DESPLIEGUE.md, sección 10.

## Base de datos

- Base en `snake_case`, Prisma en camelCase con `@map` / `@@map`.
- Montos en guaraníes sin decimales: `Decimal @db.Decimal(15, 0)`; aritmética con `Prisma.Decimal`.
- Fechas en UTC (`creado_el`, `modificado_el`); se presentan en `America/Asuncion`.
- `cupon.id` forma la serie impresa (`%08d-n`): nunca renumerar.
- `CHECK` que Prisma no expresa van a mano en la migración (`--create-only`).
- Prisma no hace `upsert` nativo en MySQL (lee y después escribe): para altas concurrentes, `create` y
  capturar P2002; para contadores, SQL atómico (`INSERT ... ON DUPLICATE KEY UPDATE`, ver `turno.model.ts`).
- Nada de DDL (`ALTER TABLE`, ...) dentro de una transacción: en MySQL la confirma implícitamente.
- `SELECT ... FOR UPDATE SKIP LOCKED` con `ORDER BY`/`LIMIT` necesita un índice que cubra el orden
  (`EXPLAIN` sin `Using filesort`): si MySQL ordena en memoria, bloquea todas las filas que lee.
- Días (`@db.Date`) en consultas raw como texto `YYYY-MM-DD`, no como `Date`, para que la zona horaria no los corra.

## Comandos

```bash
npm run dev                  # tsx watch
npm run build && npm start   # dist/server.js
./desplegar.sh               # producción en el kiosco (pm2): ver DESPLIEGUE.md
npm run typecheck · npm run lint · npm test
npx prisma migrate dev --name <descripcion>
npm run sistema:inicializar  # parámetros del sorteo que falten (idempotente)
npm run sqlite:migrar -- <el_halcon_sorteos.db> [--simular]   # migración única desde el back PHP
npm run prueba:carga -- --url https://<IP>:4200/api --ca "$(mkcert -CAROOT)/rootCA.pem" --base-de-prueba \
  [--pcs 8] [--kioscos 3] [--segundos 20] [--rafaga 100] [--documento <cédula existente>]
  # varias PCs y kioscos a la vez; verifica invariantes. SOLO base de prueba: deja PCs y turnos.
```

## Reglas para el agente

- No modificar migraciones ya aplicadas; crear una nueva.
- Antes de dar una tarea por terminada: `npm run typecheck`, `npm run lint` y `npm test` sin errores,
  sin `any`, `@ts-ignore`, `eslint-disable` ni tests en `skip`.
