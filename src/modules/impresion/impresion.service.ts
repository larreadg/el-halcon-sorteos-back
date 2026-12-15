import { AppError } from "../../errors/app-error.js";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import * as cuponService from "../cupon/cupon.service.js";
import { enviarACups } from "./impresion.impresora.js";
import { tickets } from "./impresion.ticket.js";
import { ticketTurno } from "./impresion.turno.js";

/** Tope de tickets por impresión, para no vaciar el rollo por un monto mal cargado. */
export const MAX_TICKETS = 50;

export async function imprimirCupon(cuponId: number) {
  const cupon = await cuponService.obtenerParaImpresion(cuponId);
  const cantidadImpresa = Math.min(cupon.cantidadCupon, MAX_TICKETS);
  if (cantidadImpresa < cupon.cantidadCupon) {
    logger.warn({ cuponId, cantidad: cupon.cantidadCupon, impresos: cantidadImpresa }, "Impresión recortada al máximo");
  }

  try {
    await enviarACups(tickets(cupon, cantidadImpresa));
  } catch (err) {
    logger.error({ err, cuponId }, "No se pudo imprimir");
    throw new AppError(500, `No se pudo imprimir: ${err instanceof Error ? err.message : String(err)}`);
  }

  return {
    cupon_id: cupon.id,
    cantidad_cupon: cupon.cantidadCupon,
    cantidad_impresa: cantidadImpresa,
    impresora: env.PRINTER_NAME,
  };
}

/** Imprime el ticket de un turno (`A12`). Lanza si la impresora no lo recibe. */
export async function imprimirTurno(codigo: string): Promise<void> {
  await enviarACups(ticketTurno(codigo));
}
