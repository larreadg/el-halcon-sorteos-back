// Primero: los mensajes de Zod en español, también para la validación de las variables de entorno.
import "../lib/zod.js";
import { z } from "zod";

function vacioComoIndefinido(v: unknown) {
  return typeof v === "string" && v.trim() === "" ? undefined : v;
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // 8000: el puerto en que el front espera la API.
  PORT: z.coerce.number().int().positive().default(8000),
  // 127.0.0.1 en desarrollo (la red entra por el dev server del front). En producción, con
  // FRONT_DIST y HTTPS, 0.0.0.0: este mismo proceso atiende a toda la red.
  HOST: z.string().min(1).default("127.0.0.1"),
  // Certificado y clave (PEM, p. ej. de mkcert). Con los dos, el server escucha por HTTPS.
  HTTPS_CERT: z.string().trim().min(1).optional(),
  HTTPS_KEY: z.string().trim().min(1).optional(),
  // Carpeta del front compilado (dist/el-halcon-sorteos-front/browser). Si está, el back lo sirve en
  // "/" y la API queda en "/api": un solo proceso y un solo puerto.
  FRONT_DIST: z.string().trim().min(1).optional(),
  // Fotos y videos del carrusel de la pantalla de turnos (se sirven en /api/medios/promociones). Sin
  // ella, la pantalla muestra solo los turnos.
  PROMOCIONES_DIR: z.string().trim().min(1).optional(),
  // Pantalla pública (relay en el servidor, src/relay): a dónde se publica cada llamado, p. ej.
  // https://turnos.el-halcon.com.py, y la clave compartida con el relay. Sin ellas no se publica.
  // Vacías (RELAY_URL=) cuentan como no definidas: el back arranca igual, sin publicar.
  RELAY_URL: z.preprocess(vacioComoIndefinido, z.url().optional()),
  RELAY_CLAVE: z.preprocess(vacioComoIndefinido, z.string().trim().min(32).optional()),
  DATABASE_URL: z.url(),
  // Solo si el front se sirve desde otro origen; con FRONT_DIST (mismo origen) no hace falta.
  CORS_ORIGIN: z.url().optional(),
  // Registro de personas del MSPBS: usuario y contraseña de su API (Basic auth).
  WS_PERSONAS_USER: z.string().min(1),
  WS_PERSONAS_USER_PW: z.string().min(1),
  // Impresora térmica: nombre de la cola de CUPS (lp -d).
  PRINTER_NAME: z.string().trim().min(1).default("FTX-TDR080UE"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
});

const parsed = envSchema
  .refine((e) => !!e.HTTPS_CERT === !!e.HTTPS_KEY, {
    message: "HTTPS_CERT y HTTPS_KEY van juntas",
    path: ["HTTPS_CERT"],
  })
  .refine((e) => !!e.RELAY_URL === !!e.RELAY_CLAVE, {
    message: "RELAY_URL y RELAY_CLAVE van juntas",
    path: ["RELAY_URL"],
  })
  .safeParse(process.env);

if (!parsed.success) {
  console.error("Variables de entorno inválidas:", z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";
