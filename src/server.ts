import { readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { detenerPantalla, iniciarPantalla } from "./modules/turno/turno.pantalla.js";

const https = env.HTTPS_CERT && env.HTTPS_KEY;
const server = https
  ? createHttpsServer({ cert: readFileSync(env.HTTPS_CERT!), key: readFileSync(env.HTTPS_KEY!) }, app)
  : createHttpServer(app);

server.listen(env.PORT, env.HOST, () => {
  logger.info(
    { front: env.FRONT_DIST ?? null },
    `Escuchando en ${https ? "https" : "http"}://${env.HOST}:${env.PORT}`,
  );
  iniciarPantalla();
});

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Cerrando servidor...");

  const forceExit = setTimeout(() => {
    logger.error("Cierre forzado por timeout");
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  // Las pantallas conectadas (streams abiertos) no dejarían cerrar el server.
  detenerPantalla();
  server.close(async (err) => {
    await prisma.$disconnect();
    if (err) logger.error({ err }, "Error al cerrar el servidor");
    process.exit(err ? 1 : 0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => {
  logger.fatal({ err: reason }, "Unhandled rejection");
  void shutdown("unhandledRejection");
});
