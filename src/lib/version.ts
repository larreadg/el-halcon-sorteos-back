import { readFileSync } from "node:fs";
import { z } from "zod";

/**
 * Versión del backend: la de package.json. La expone `GET /health`.
 *
 * La ruta es relativa a este archivo y vale igual para `src/lib` (tsx, tests) y para `dist/lib`
 * (imagen de producción, que copia package.json a la raíz de la app).
 */
export const VERSION_API = z
  .object({ version: z.string().regex(/^\d+\.\d+\.\d+$/) })
  .parse(JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"))).version;
