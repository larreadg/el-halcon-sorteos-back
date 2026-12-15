# Migración: PHP/Flight + SQLite → Node.js + Prisma + MySQL

Rama `feat/migracion-node-prisma`. Stack espejado de `factyble-gestion-back` (ver `CLAUDE.md`).

## Qué cambió

| | Antes | Ahora |
|---|---|---|
| Runtime | PHP 8 + Flight (vendorizado) | Node 24 + TypeScript + Express 5 |
| Base | SQLite (`el_halcon_sorteos.db`) | MySQL 8 + Prisma 7 (`adapter-mariadb`) |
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

| SQLite | MySQL |
|---|---|
| `fecha_creacion` / `fecha_actualizacion` TEXT (hora local) | `creado_el` / `modificado_el` DATETIME(3) en UTC |
| `monto_compra` REAL | `DECIMAL(15,0)` + `CHECK > 0` |
| `cantidad_cupon` INTEGER CHECK | INTEGER + `CHECK > 0` |
| `parametro.tipo` TEXT CHECK | `ENUM('integer','real','text')` |
| TEXT sin límite | `VARCHAR` (nombres/apellidos/ciudad 100, documento/teléfono 20) |

La respuesta al front sigue usando `fecha_creacion` / `fecha_actualizacion` (los mapea el controller).

## Corte a producción

Requisitos: Node 24 en la máquina del kiosco (donde está la impresora y CUPS) y el MySQL que ya
tiene (8.0.16 o superior: `mysql --version`).

1. Crear la base y un usuario propio (no usar `root`):
   ```sql
   CREATE DATABASE el_halcon_sorteos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'sorteos_app'@'localhost' IDENTIFIED BY '<clave>';
   GRANT ALL PRIVILEGES ON el_halcon_sorteos.* TO 'sorteos_app'@'localhost';
   ```
   `prisma migrate dev` (solo en desarrollo) además necesita crear una base temporal: ahí el usuario
   necesita `CREATE`/`DROP` globales, o usar `root` en la máquina de desarrollo.
2. En el back: `npm ci`, completar `.env` (ver `.env.example`), `npm run build`.
3. `npx prisma migrate deploy`.
4. Frenar el back PHP y copiar el `el_halcon_sorteos.db` final.
5. `npm run sqlite:migrar -- <ruta.db> --simular` → revisar el resumen. Después sin `--simular`.
   El script trae parámetros, ciudades, clientes y cupones conservando ids (InnoDB sigue el
   AUTO_INCREMENT solo) y verifica conteos y totales dentro de la transacción (si no coincide, no queda nada).
6. (Solo si la base es nueva y no hay `.db`) `npm run sistema:inicializar` para los parámetros.
   **Las ciudades solo existen en el `.db` viejo**: sin él, `/ciudades` queda vacío.
7. Levantar `npm start` como servicio (systemd/PM2) con un usuario que pueda usar `lp`.
8. Smoke test: `/health`, buscar un cliente, generar e imprimir un cupón.
9. Rollback: el `.db` y el back PHP (rama `main`) quedan intactos; volver es levantar PHP de nuevo.

## Verificado (MySQL 8.4 local, 2026-12-14)

- Migraciones aplicadas de cero con `prisma migrate deploy`; sin diferencias entre el schema y la base.
- Los CHECK se aplican (monto 0 y turno atendido sin PC, rechazados).
- 20 `POST /turnos` simultáneos: A1..A20, todos únicos, sin deadlocks. Con la hora de Asunción en el
  día 14 y UTC ya en el 15, el turno queda en el 14.
- 8 altas simultáneas de la misma cédula: un solo cliente.
- Endpoints de clientes, cupones, ciudades y PCs con los códigos del contrato; fechas en hora de Asunción.
- Script desde SQLite (`.db` sintético con el schema del PHP): conserva ids con huecos (1, 3, 4), fechas
  en UTC correctas, monto con decimales redondeado con aviso, `AUTO_INCREMENT` sigue en 5, una segunda
  corrida se rechaza.

## Concurrencia por HTTPS en la red (`npm run prueba:carga`, 2026-12-14)

Contra `https://<IP de la wifi>:4200/api` (front + proxy), 8 PCs y 3 kioscos simulados: alta de PCs
con nombre duplicado y renombres cruzados (409, nunca 500); ráfaga de 100 turnos (consecutivos, sin
repetir) repartidos entre las 8 PCs sin duplicados ni pérdidas; 20 rondas de las 8 PCs llamando en el
mismo instante (ninguna recibe "no hay turnos" con turnos esperando); 20 s de uso mixto (~375 turnos,
cada uno llamado una vez, pantallas consistentes); borrar una PC mientras llama (404/409 consistentes);
30 compras simultáneas del mismo cliente. Cambio de día a la medianoche de Asunción: A1 del día nuevo.

La prueba encontró y quedó corregido: sin el índice `(fecha, estado, numero)`, 136 de 160 llamados
simultáneos respondían "no hay turnos" (MySQL bloqueaba todos los pendientes al ordenar); y borrar una
PC a mitad de un llamado daba 500 en lugar de 404.

## No verificado

- La impresión real por CUPS en el kiosco (en Windows no hay `lp`).
- La versión de MySQL del kiosco: tiene que ser 8.0.16 o superior.
