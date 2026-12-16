import { readdir } from "node:fs/promises";
import { extname, resolve } from "node:path";
import express from "express";

export type TipoPromocion = "imagen" | "video";
export type Promocion = { archivo: string; tipo: TipoPromocion };

const EXTENSIONES: Record<string, TipoPromocion> = {
  ".jpg": "imagen",
  ".jpeg": "imagen",
  ".png": "imagen",
  ".webp": "imagen",
  ".gif": "imagen",
  ".mp4": "video",
  ".webm": "video",
};

/**
 * Fotos y videos del carrusel de la pantalla: los archivos de la carpeta, en el orden de sus nombres
 * ("2.jpg" antes que "10.jpg"; para elegir el orden, numerarlos). Sin carpeta, ninguno.
 * La usan el back del local (PROMOCIONES_DIR) y el relay público (src/relay).
 */
export async function listarPromociones(carpeta: string | null | undefined): Promise<Promocion[]> {
  if (!carpeta) return [];
  let nombres: string[];
  try {
    nombres = await readdir(resolve(carpeta));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  return nombres
    .filter((n) => !n.startsWith(".") && EXTENSIONES[extname(n).toLowerCase()])
    .sort((a, b) => a.localeCompare(b, "es", { numeric: true, sensitivity: "base" }))
    .map((archivo) => ({ archivo, tipo: EXTENSIONES[extname(archivo).toLowerCase()] as TipoPromocion }));
}

/**
 * Archivos de la pantalla (audios, promociones) sin caché fuerte: las promociones se cambian copiando
 * archivos, sin desplegar; el navegador revalida con ETag. Sin listado ni archivos ocultos.
 */
export function medioEstatico(carpeta: string) {
  return express.static(resolve(carpeta), {
    index: false,
    dotfiles: "ignore",
    setHeaders(res) {
      res.setHeader("Cache-Control", "no-cache");
    },
  });
}
