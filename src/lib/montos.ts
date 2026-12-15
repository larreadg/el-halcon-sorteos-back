import { Prisma } from "../generated/prisma/client.js";

/**
 * Guaraníes para mostrar, con formato `es-PY`: sin decimales, con punto de miles y el prefijo
 * `Gs.` (`Gs. 552.500`). Solo presenta: el monto ya viene calculado.
 */
export function formatoGuaranies(monto: Prisma.Decimal): string {
  const texto = monto.toFixed(0);
  const negativo = texto.startsWith("-");
  const miles = (negativo ? texto.slice(1) : texto).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `Gs. ${negativo ? "-" : ""}${miles}`;
}
