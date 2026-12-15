# Migración: PHP/Flight + SQLite → Node.js + Prisma + PostgreSQL

Rama `feat/migracion-node-prisma`. Stack espejado de `factyble-gestion-back` (ver `CLAUDE.md`).

## Qué cambió

| | Antes | Ahora |
|---|---|---|
| Runtime | PHP 8 + Flight (vendorizado) | Node 24 + TypeScript + Express 5 |
| Base | SQLite (`el_halcon_sorteos.db`) | PostgreSQL + Prisma 7 (`adapter-pg`) |
| Validación | a mano en controllers | Zod 4 en `*.schema.ts` + middleware `validate` |
| Config | `.env` parseado a mano | `--env-file` de Node + validación Zod al arrancar |
| Impresión | archivo en `/tmp` + `exec("lp ...")` | `spawn("lp", [...])` por stdin, sin shell ni archivo |

**El contrato HTTP no cambió**: mismas rutas, puerto 8000, mismo envelope `{code,status,message,data}`
y mismos códigos de error. El front funciona sin tocarlo.

### Cambios de comportamiento (intencionales)

1. **Registro de personas caído → 503** (antes 404, y el front decía "no encontrado"). Ahora el front
   muestra "Error de conexión".
2. **Alta concurrente del mismo documento**: `upsert` en lugar de INSERT (antes daba 500 por UNIQUE).
3. **Parámetros mal configurados → 500** (antes 400, y el front mostraba el aviso de monto mínimo).
4. **`monto_compra` tiene que ser entero** (guaraníes). El teclado del front ya manda enteros.
5. **Documento**: solo dígitos (1 a 20). **Id no numérico → 400** (antes 500).
6. **Tickets**: tildes y Ñ se transliteran en mayúsculas correctamente (`PEÑA` → `PENA`; antes
   `strtoupper` de PHP dejaba minúsculas acentuadas). Sigue el tope de 50 tickets; la respuesta suma
   `cantidad_impresa` y el recorte queda en el log.
7. **CORS** restringido a `CORS_ORIGIN` (antes `*`). Se agrega `helmet`.
8. **Zona horaria** `America/Asuncion` (antes `America/Argentina/Buenos_Aires`; mismo offset hoy).
9. URL del registro de personas fija en el código, como en factyble. Las variables pasan a ser
   `WS_PERSONAS_USER` / `WS_PERSONAS_USER_PW`.

### Modelo de datos

| SQLite | PostgreSQL |
|---|---|
| `fecha_creacion` / `fecha_actualizacion` TEXT (hora local) | `creado_el` / `modificado_el` timestamp en UTC |
| `monto_compra` REAL | `DECIMAL(15,0)` + `CHECK > 0` |
| `cantidad_cupon` INTEGER CHECK | INTEGER + `CHECK > 0` |
| `parametro.tipo` TEXT CHECK | enum `parametro_tipo` |
| TEXT sin límite | `VARCHAR` (nombres/apellidos/ciudad 100, documento/teléfono 20) |

La respuesta al front sigue usando `fecha_creacion` / `fecha_actualizacion` (los mapea el controller).

## Corte a producción

Requisitos: Node 24 en la máquina del kiosco (donde está la impresora y CUPS), PostgreSQL accesible.

1. Crear la base y un rol propio (no usar `postgres`):
   ```sql
   CREATE ROLE sorteos_app LOGIN;
   \password sorteos_app
   CREATE DATABASE el_halcon_sorteos OWNER sorteos_app;
   ```
2. En el back: `npm ci`, completar `.env` (ver `.env.example`), `npm run build`.
3. `npx prisma migrate deploy`.
4. Frenar el back PHP y copiar el `el_halcon_sorteos.db` final.
5. `npm run sqlite:migrar -- <ruta.db> --simular` → revisar el resumen. Después sin `--simular`.
   El script trae parámetros, ciudades, clientes y cupones conservando ids, ajusta las secuencias y
   verifica conteos y totales dentro de la transacción (si no coincide, no queda nada).
6. (Solo si la base es nueva y no hay `.db`) `npm run sistema:inicializar` para los parámetros.
   **Las ciudades solo existen en el `.db` viejo**: sin él, `/ciudades` queda vacío.
7. Levantar `npm start` como servicio (systemd/PM2) con un usuario que pueda usar `lp`.
8. Smoke test: `/health`, buscar un cliente, generar e imprimir un cupón.
9. Rollback: el `.db` y el back PHP (rama `main`) quedan intactos; volver es levantar PHP de nuevo.

## Verificado

- `npm run typecheck`, `npm run lint`, `npm test` (23 tests) sin errores.
- Migración de datos probada con un `.db` sintético con el esquema viejo: ids con huecos, fechas,
  montos con decimales, secuencias, verificación y rechazo de una segunda corrida.
- Server levantado contra PostgreSQL 15 local: todos los endpoints con sus 200/201/400/404 y CORS.

## No verificado

- Impresión real (en Windows no hay `lp`; falla con 500 como corresponde).
- Llamada real al registro de personas (cubierta con tests unitarios con mocks).
- PostgreSQL 18 (se probó en 15; el esquema no usa nada específico de una versión).
