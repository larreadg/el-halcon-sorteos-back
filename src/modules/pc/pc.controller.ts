import type { RequestHandler } from "express";
import { formatoFechaHora } from "../../lib/fechas.js";
import { ok } from "../../lib/response.js";
import type { PcRegistro } from "./pc.model.js";
import type { ActualizarPcInput, CrearPcInput } from "./pc.schema.js";
import * as pcService from "./pc.service.js";

function pcDto(pc: PcRegistro) {
  return {
    id: pc.id,
    nombre: pc.nombre,
    activa: pc.activa,
    fecha_creacion: formatoFechaHora(pc.creadoEl),
    fecha_actualizacion: formatoFechaHora(pc.modificadoEl),
  };
}

function idDe(params: unknown): number {
  return (params as { id: number }).id;
}

export const listarPcs: RequestHandler = async (_req, res) => {
  ok(res, (await pcService.listar()).map(pcDto));
};

export const crearPc: RequestHandler = async (req, res) => {
  const pc = await pcService.crear(req.body as CrearPcInput);
  ok(res, pcDto(pc), "PC creada", 201);
};

export const actualizarPc: RequestHandler = async (req, res) => {
  const pc = await pcService.actualizar(idDe(req.params), req.body as ActualizarPcInput);
  ok(res, pcDto(pc), "PC actualizada");
};

export const eliminarPc: RequestHandler = async (req, res) => {
  await pcService.eliminar(idDe(req.params));
  ok(res, null, "PC eliminada");
};
