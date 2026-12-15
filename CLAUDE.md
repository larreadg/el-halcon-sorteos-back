# El Halcón Sorteos — Backend

API del kiosco de sorteos: busca al cliente por cédula (registro de personas del MSPBS), completa sus
datos, registra la compra, calcula los cupones y los imprime en la térmica por CUPS.
Repo hermano: `../el-halcon-sorteos-front` (Angular).

Stack y convenciones espejados de `factyble-gestion-back`.

## Stack

- TypeScript (strict) + Node 24, ESM (`"type": "module"`, imports relativos con `.js`)
- Express 5
- Prisma 7 con driver adapter `@prisma/adapter-pg` (CLI y cliente fijados en 7.x)
- PostgreSQL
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

El front (`src/app/services/cliente.service.ts`) consume estas rutas **sin prefijo** en el puerto 8000:

| Método | Ruta | Éxito |
|---|---|---|
| GET | `/health` | 200 |
| GET | `/ciudades` | 200 |
| GET | `/clientes/documento/:documento` | 200 · 404 no existe · 503 registro caído |
| PUT | `/clientes/:id` | 200 · 400 · 404 |
| POST | `/clientes/:id/cupones` | 201 · 400 (monto mínimo: el front muestra su aviso con este código) · 404 |
| POST | `/cupones/:id/imprimir` | 200 · 404 · 500 |

- Envelope: `{ code, status: "success" | "fail" | "error", message, data }` (`src/lib/response.ts`).
- Datos inválidos → **400** (no 422).
- Campos en snake_case (`fecha_creacion`, `monto_compra`, `cantidad_cupon`, `cliente_id`); fechas
  `YYYY-MM-DD HH:mm:ss` en hora de Asunción; `monto_compra` como número.

## Base de datos

- Base en `snake_case`, Prisma en camelCase con `@map` / `@@map`.
- Montos en guaraníes sin decimales: `Decimal @db.Decimal(15, 0)`; aritmética con `Prisma.Decimal`.
- Fechas en UTC (`creado_el`, `modificado_el`); se presentan en `America/Asuncion`.
- `cupon.id` forma la serie impresa (`%08d-n`): nunca renumerar.
- `CHECK` que Prisma no expresa van a mano en la migración (`--create-only`).

## Comandos

```bash
npm run dev                  # tsx watch
npm run build && npm start   # dist/server.js
npm run typecheck · npm run lint · npm test
npx prisma migrate dev --name <descripcion>
npm run sistema:inicializar  # parámetros del sorteo que falten (idempotente)
npm run sqlite:migrar -- <el_halcon_sorteos.db> [--simular]   # migración única desde el back PHP
```

## Reglas para el agente

- No modificar migraciones ya aplicadas; crear una nueva.
- Antes de dar una tarea por terminada: `npm run typecheck`, `npm run lint` y `npm test` sin errores,
  sin `any`, `@ts-ignore`, `eslint-disable` ni tests en `skip`.
