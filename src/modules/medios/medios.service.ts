import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "../../config/env.js";
import { listarPromociones, type Promocion } from "../../lib/promociones.js";

export type { Promocion, TipoPromocion } from "../../lib/promociones.js";

/** Audios de los turnos (t_<n>.mp3), generados con audios/generar.py y versionados en el repo. */
export const CARPETA_AUDIOS_TICKETS = fileURLToPath(new URL("../../../audios/tickets", import.meta.url));
/** Sonidos de la pantalla: timbre.mp3 (suena antes de cada anuncio; el del sistema anterior). */
export const CARPETA_AUDIOS_EFECTOS = fileURLToPath(new URL("../../../audios/efectos", import.meta.url));

/** Carpeta de las promociones (PROMOCIONES_DIR), o `null` si no está configurada. */
export function carpetaPromociones(dir = env.PROMOCIONES_DIR): string | null {
  return dir ? resolve(dir) : null;
}

/** Fotos y videos del carrusel de la pantalla (ver listarPromociones). */
export function promociones(dir = env.PROMOCIONES_DIR): Promise<Promocion[]> {
  return listarPromociones(carpetaPromociones(dir));
}
