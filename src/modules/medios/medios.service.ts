import { readdir } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "../../config/env.js";

export type TipoPromocion = "imagen" | "video";

const EXTENSIONES: Record<string, TipoPromocion> = {
  ".jpg": "imagen",
  ".jpeg": "imagen",
  ".png": "imagen",
  ".webp": "imagen",
  ".gif": "imagen",
  ".mp4": "video",
  ".webm": "video",
};

/** Audios de los turnos (t_<n>.mp3), generados con audios/generar.py y versionados en el repo. */
export const CARPETA_AUDIOS_TICKETS = fileURLToPath(new URL("../../../audios/tickets", import.meta.url));

/** Carpeta de las promociones (PROMOCIONES_DIR), o `null` si no está configurada. */
export function carpetaPromociones(dir = env.PROMOCIONES_DIR): string | null {
  return dir ? resolve(dir) : null;
}

/**
 * Fotos y videos del carrusel de la pantalla: los archivos de PROMOCIONES_DIR, en el orden de sus
 * nombres ("2.jpg" antes que "10.jpg"; para elegir el orden, numerarlos). Sin carpeta, ninguno.
 */
export async function promociones(dir = env.PROMOCIONES_DIR): Promise<{ archivo: string; tipo: TipoPromocion }[]> {
  const carpeta = carpetaPromociones(dir);
  if (!carpeta) return [];
  let nombres: string[];
  try {
    nombres = await readdir(carpeta);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  return nombres
    .filter((n) => !n.startsWith(".") && EXTENSIONES[extname(n).toLowerCase()])
    .sort((a, b) => a.localeCompare(b, "es", { numeric: true, sensitivity: "base" }))
    .map((archivo) => ({ archivo, tipo: EXTENSIONES[extname(archivo).toLowerCase()] as TipoPromocion }));
}
