import { app } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";

const server = app.listen(env.PORT, env.HOST, () => {
  logger.info(`API escuchando en http://${env.HOST}:${env.PORT}`);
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
