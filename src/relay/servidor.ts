// Primero: los mensajes de Zod en español.
import "../lib/zod.js";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { pino } from "pino";
import { z } from "zod";
import { crearRelay } from "./relay.js";

/**
 * Arranque del relay de la pantalla pública (contenedor el-halcon-turnos, ver relay/ y DESPLIEGUE.md).
 * Independiente del resto del back: no usa la base ni src/config/env.ts.
 */
const env = z
  .object({
    PORT: z.coerce.number().int().positive().default(3002),
    HOST: z.string().min(1).default("127.0.0.1"),
    RELAY_CLAVE: z.string().trim().min(32),
    FRONT_DIST: z.string().trim().min(1).optional(),
    PROMOCIONES_DIR: z.string().trim().min(1).optional(),
    AUDIOS_DIR: z
      .string()
      .trim()
      .min(1)
      .default(fileURLToPath(new URL("../../audios/tickets", import.meta.url))),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  })
  .safeParse(process.env);

if (!env.success) {
  console.error("Variables de entorno inválidas:", z.flattenError(env.error).fieldErrors);
  process.exit(1);
}

const logger = pino({ level: env.data.LOG_LEVEL });
const relay = crearRelay({
  clave: env.data.RELAY_CLAVE,
  audiosDir: env.data.AUDIOS_DIR,
  frontDist: env.data.FRONT_DIST,
  promocionesDir: env.data.PROMOCIONES_DIR,
});
const server = createServer(relay.app);

server.listen(env.data.PORT, env.data.HOST, () => {
  logger.info(`Relay de la pantalla escuchando en http://${env.data.HOST}:${env.data.PORT}`);
});

function cerrar(signal: string) {
  logger.info({ signal }, "Cerrando relay...");
  relay.cerrar();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5_000).unref();
}
process.on("SIGINT", () => cerrar("SIGINT"));
process.on("SIGTERM", () => cerrar("SIGTERM"));
