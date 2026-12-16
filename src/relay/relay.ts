import { createHash, timingSafeEqual } from "node:crypto";
import { join, resolve } from "node:path";
import express, { type RequestHandler } from "express";
import helmet from "helmet";
import { z } from "zod";
import { listarPromociones, medioEstatico } from "../lib/promociones.js";
import { fallo, ok } from "../lib/response.js";
import { CanalSse } from "../lib/sse.js";

/**
 * Relay de la pantalla de turnos pública (turnos.el-halcon.com.py, en el servidor de la ferretería).
 * No tiene base de datos: guarda en memoria el último estado que publica el back del local
 * (PUT /api/estado, con la clave compartida) y lo reenvía al instante a las pantallas conectadas.
 * Sirve la misma pantalla del front (#/pantalla) con las mismas rutas que el back del local:
 *   GET /api/turnos/pantalla[/eventos]  ·  GET /api/medios/promociones[/<archivo>]
 *   GET /api/medios/audios/{tickets/t_<n>,efectos/timbre}.mp3
 */
export type OpcionesRelay = {
  /** Clave que manda el local en `Authorization: Bearer <clave>`. */
  clave: string;
  /** Carpeta audios del back: tickets/ (t_<n>.mp3) y efectos/ (timbre.mp3). */
  audiosDir: string;
  /** Front compilado (dist/el-halcon-sorteos-front/browser). */
  frontDist?: string;
  promocionesDir?: string;
  latidoMs?: number;
};

const estadoSchema = z.object({
  turnos: z
    .array(
      z.object({
        id: z.number().int(),
        codigo: z.string().max(12),
        numero: z.number().int().positive(),
        pc_nombre: z.string().max(100).nullable(),
        anuncio: z.number().int().nonnegative(),
      }),
    )
    .max(50),
  ahora: z.number().int().nonnegative(),
});
export type EstadoRelay = z.infer<typeof estadoSchema>;

/** Un estado más viejo que el guardado se ignora (llegó tarde), salvo que el reloj del local se
 * haya atrasado más que esto. */
const TOLERANCIA_RELOJ_MS = 60_000;

export function crearRelay(op: OpcionesRelay) {
  const app = express();
  const canal = new CanalSse<EstadoRelay>(op.latidoMs);
  let estado: EstadoRelay = { turnos: [], ahora: 0 };
  const huellaClave = huella(op.clave);

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  // HSTS, X-Frame-Options, nosniff y Referrer-Policy los pone nginx (cabeceras-seguridad.conf).
  app.use(
    helmet({
      strictTransportSecurity: false,
      xFrameOptions: false,
      xContentTypeOptions: false,
      referrerPolicy: false,
    }),
  );

  const autorizado: RequestHandler = (req, res, next) => {
    const [tipo, valor] = (req.get("authorization") ?? "").split(" ");
    if (tipo !== "Bearer" || !valor || !timingSafeEqual(huella(valor), huellaClave)) {
      fallo(res, 401, "Clave inválida");
      return;
    }
    next();
  };

  app.put("/api/estado", autorizado, express.json({ limit: "32kb" }), (req, res) => {
    const r = estadoSchema.safeParse(req.body);
    if (!r.success) {
      fallo(res, 400, "Estado inválido", z.flattenError(r.error));
      return;
    }
    const nuevo = r.data;
    if (nuevo.ahora < estado.ahora && estado.ahora - nuevo.ahora < TOLERANCIA_RELOJ_MS) {
      res.status(204).end();
      return;
    }
    const cambio = JSON.stringify(nuevo.turnos) !== JSON.stringify(estado.turnos);
    estado = nuevo;
    if (cambio) canal.enviar(estado);
    res.status(204).end();
  });

  app.get("/api/health", (_req, res) => {
    ok(res, { pantallas: canal.cantidad, ultimo_estado: estado.ahora || null });
  });
  app.get("/api/turnos/pantalla", (_req, res) => {
    ok(res, estado);
  });
  app.get("/api/turnos/pantalla/eventos", (req, res) => {
    // Recién reiniciado (sin nada del local todavía) no se manda estado: la pantalla que se reconecta
    // sigue mostrando lo último, y el local lo republica en menos de 30 s.
    canal.agregar(req, res, estado.ahora ? estado : undefined);
  });
  app.get("/api/medios/promociones", async (_req, res) => {
    ok(res, await listarPromociones(op.promocionesDir));
  });
  app.use("/api/medios/audios/tickets", medioEstatico(join(op.audiosDir, "tickets")));
  app.use("/api/medios/audios/efectos", medioEstatico(join(op.audiosDir, "efectos")));
  if (op.promocionesDir) app.use("/api/medios/promociones", medioEstatico(op.promocionesDir));
  app.use("/api", (_req, res) => {
    fallo(res, 404, "No encontrado");
  });

  if (op.frontDist) {
    const front = resolve(op.frontDist);
    // Este sitio es solo la pantalla: la raíz lleva a ella (navegación con hash: #/pantalla).
    app.get("/", (_req, res) => res.redirect(302, "/pantalla#/pantalla"));
    app.get("/pantalla", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile("index.html", { root: front });
    });
    app.use(
      express.static(front, {
        index: false,
        setHeaders(res, ruta) {
          res.setHeader(
            "Cache-Control",
            ruta.endsWith(".html") ? "no-cache" : "public, max-age=31536000, immutable",
          );
        },
      }),
    );
  }

  return { app, cerrar: () => canal.cerrar() };
}

function huella(texto: string): Buffer {
  return createHash("sha256").update(texto).digest();
}
