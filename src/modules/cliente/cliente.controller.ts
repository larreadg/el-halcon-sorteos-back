import type { RequestHandler } from "express";
import { formatoFechaHora } from "../../lib/fechas.js";
import { ok } from "../../lib/response.js";
import type { ClienteRegistro } from "./cliente.model.js";
import * as clienteService from "./cliente.service.js";
import type { ActualizarClienteInput } from "./cliente.schema.js";

/** Forma de respuesta que espera el front (snake_case, fechas en hora de Asunción). */
function clienteDto(c: ClienteRegistro) {
  return {
    id: c.id,
    nombres: c.nombres,
    apellidos: c.apellidos,
    documento: c.documento,
    telefono: c.telefono,
    ciudad: c.ciudad,
    fecha_creacion: formatoFechaHora(c.creadoEl),
    fecha_actualizacion: formatoFechaHora(c.modificadoEl),
  };
}

export const obtenerPorDocumento: RequestHandler<{ documento: string }> = async (req, res) => {
  const cliente = await clienteService.obtenerPorDocumento(req.params.documento);
  ok(res, clienteDto(cliente));
};

export const actualizar: RequestHandler = async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  const cliente = await clienteService.actualizar(id, req.body as ActualizarClienteInput);
  ok(res, clienteDto(cliente), "Cliente actualizado");
};
