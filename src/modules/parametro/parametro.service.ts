import { Prisma } from "../../generated/prisma/client.js";
import * as parametroModel from "./parametro.model.js";

/** Claves de la tabla `parametro` y sus valores iniciales (`npm run sistema:inicializar`). */
export const PARAMETROS_INICIALES = [
  { clave: "monto_por_regla", valor: "5000", tipo: "real" },
  { clave: "cupones_por_regla", valor: "1", tipo: "integer" },
] as const;

export type ReglaCupones = { montoPorRegla: Prisma.Decimal; cuponesPorRegla: number };

/**
 * Regla de generación de cupones: cada `montoPorRegla` guaraníes de compra dan `cuponesPorRegla`
 * cupones. Un parámetro que falta o es inválido es un error de configuración del servidor (500).
 */
export async function reglaCupones(): Promise<ReglaCupones> {
  const filas = await parametroModel.buscarPorClaves(["monto_por_regla", "cupones_por_regla"]);
  const valores = new Map(filas.map((f) => [f.clave, f.valor]));

  let montoPorRegla: Prisma.Decimal;
  try {
    montoPorRegla = new Prisma.Decimal(valores.get("monto_por_regla") ?? "0");
  } catch {
    montoPorRegla = new Prisma.Decimal(0);
  }
  const cuponesPorRegla = Number(valores.get("cupones_por_regla") ?? "0");

  if (!montoPorRegla.isFinite() || montoPorRegla.lte(0)) {
    throw new Error("Parámetro monto_por_regla faltante o inválido: tiene que ser mayor a cero");
  }
  if (!Number.isInteger(cuponesPorRegla) || cuponesPorRegla <= 0) {
    throw new Error("Parámetro cupones_por_regla faltante o inválido: tiene que ser un entero mayor a cero");
  }
  return { montoPorRegla, cuponesPorRegla };
}
