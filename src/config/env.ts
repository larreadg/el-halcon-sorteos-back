// Primero: los mensajes de Zod en español, también para la validación de las variables de entorno.
import "../lib/zod.js";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // 8000: el puerto en que el front espera la API.
  PORT: z.coerce.number().int().positive().default(8000),
  // Solo la máquina local: en la red se entra por el front (HTTPS), que reenvía /api al back.
  HOST: z.string().min(1).default("127.0.0.1"),
  DATABASE_URL: z.url(),
  CORS_ORIGIN: z.url(),
  // Registro de personas del MSPBS: usuario y contraseña de su API (Basic auth).
  WS_PERSONAS_USER: z.string().min(1),
  WS_PERSONAS_USER_PW: z.string().min(1),
  // Impresora térmica: nombre de la cola de CUPS (lp -d).
  PRINTER_NAME: z.string().trim().min(1).default("FTX-TDR080UE"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Variables de entorno inválidas:", z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";
