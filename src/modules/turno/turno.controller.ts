import type { RequestHandler } from "express";
import { formatoFechaHora } from "../../lib/fechas.js";
import { ok } from "../../lib/response.js";
import type { TurnoAtendido } from "./turno.model.js";
import type { LlamarSiguienteInput } from "./turno.schema.js";
import * as turnoService from "./turno.service.js";

function turnoAtendidoDto(t: TurnoAtendido | null) {
  if (!t) return null;
  return {
    id: t.id,
    codigo: turnoService.codigoTurno(t.numero),
    numero: t.numero,
    fecha: t.fecha.toISOString().slice(0, 10),
    pc_id: t.pc?.id ?? null,
    pc_nombre: t.pc?.nombre ?? null,
    fecha_atencion: t.atendidoEl ? formatoFechaHora(t.atendidoEl) : null,
  };
}

export const sacarTurno: RequestHandler = async (_req, res) => {
  const { turno, codigo, impreso } = await turnoService.sacarTurno();
  ok(
    res,
    {
      id: turno.id,
      codigo,
      numero: turno.numero,
      fecha: turno.fecha.toISOString().slice(0, 10),
      fecha_creacion: formatoFechaHora(turno.creadoEl),
      impreso,
    },
    impreso ? "Turno impreso" : "Turno generado, pero no se pudo imprimir",
    201,
  );
};

export const llamarSiguiente: RequestHandler = async (req, res) => {
  const { pc_id } = req.body as LlamarSiguienteInput;
  const { turno, pendientes } = await turnoService.llamarSiguiente(pc_id);
  ok(
    res,
    { turno: turnoAtendidoDto(turno), pendientes },
    turno ? `Turno ${turnoService.codigoTurno(turno.numero)} llamado` : "No hay turnos pendientes",
  );
};

export const llamarNuevamente: RequestHandler = async (req, res) => {
  const { pc_id } = req.body as LlamarSiguienteInput;
  const { turno } = await turnoService.llamarNuevamente(pc_id);
  ok(
    res,
    { turno: turnoAtendidoDto(turno) },
    turno ? `Turno ${turnoService.codigoTurno(turno.numero)} llamado nuevamente` : "Todavía no llamaste ningún turno hoy",
  );
};

/**
 * Pantalla de turnos. `anuncio`: marca (ms) del último anuncio de cada turno; la pantalla anuncia los
 * que tienen una marca mayor a la última que vio (llamados nuevos y llamados nuevamente).
 */
export const pantalla: RequestHandler = async (_req, res) => {
  const turnos = await turnoService.pantalla();
  ok(res, {
    turnos: turnos.map((t) => ({
      id: t.id,
      codigo: turnoService.codigoTurno(t.numero),
      numero: t.numero,
      pc_nombre: t.pc?.nombre ?? null,
      anuncio: t.anunciadoEl?.getTime() ?? 0,
    })),
  });
};

export const atencion: RequestHandler = async (req, res) => {
  const { pc_id } = req.query as unknown as { pc_id: number };
  const { actual, pendientes } = await turnoService.atencion(pc_id);
  ok(res, { actual: turnoAtendidoDto(actual), pendientes });
};
