import type { RequestHandler } from "express";
import { formatoFechaHora } from "../../lib/fechas.js";
import { ok } from "../../lib/response.js";
import type { CuponRegistro } from "./cupon.model.js";
import * as cuponService from "./cupon.service.js";
import type { GenerarCuponesInput } from "./cupon.schema.js";

/**
 * Forma de respuesta que espera el front (snake_case). `monto_compra` va como número: guaraníes
 * enteros, muy por debajo de Number.MAX_SAFE_INTEGER.
 */
function cuponDto(c: CuponRegistro) {
  return {
    id: c.id,
    cliente_id: c.clienteId,
    monto_compra: c.montoCompra.toNumber(),
    cantidad_cupon: c.cantidadCupon,
    fecha_creacion: formatoFechaHora(c.creadoEl),
  };
}

export const generar: RequestHandler = async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  const { monto_compra } = req.body as GenerarCuponesInput;
  const cupon = await cuponService.generar(id, monto_compra);
  ok(res, cuponDto(cupon), "Cupones generados", 201);
};
