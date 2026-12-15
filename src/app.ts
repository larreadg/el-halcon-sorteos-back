import { resolve } from "node:path";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middlewares/error-handler.js";
import { apiRouter } from "./routes.js";

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet());
if (env.CORS_ORIGIN) app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(express.json({ limit: "100kb" }));

// El front llama a /api/... en su propio origen: en producción llega directo acá; en desarrollo, el
// proxy de ng serve quita el prefijo. Las rutas sin prefijo quedan para ese proxy.
app.use("/api", apiRouter);
app.use(apiRouter);

// Front compilado (producción): index.html sin caché, así un despliegue nuevo se ve al recargar; el
// resto lleva hash en el nombre y se cachea un año. Navegación con hash (#/...): solo hace falta "/".
if (env.FRONT_DIST) {
  app.use(
    express.static(resolve(env.FRONT_DIST), {
      index: "index.html",
      setHeaders(res, ruta) {
        res.setHeader(
          "Cache-Control",
          ruta.endsWith(".html") ? "no-cache" : "public, max-age=31536000, immutable",
        );
      },
    }),
  );
}

app.use(notFoundHandler);
app.use(errorHandler);
