import { diaComoDate, diaLocal } from "../../lib/fechas.js";
import { NotFoundError } from "../../errors/app-error.js";
import { esConflictoTransaccion, esViolacionFk } from "../../lib/errores-prisma.js";
import { logger } from "../../lib/logger.js";
import * as impresionService from "../impresion/impresion.service.js";
import * as pcService from "../pc/pc.service.js";
import * as turnoModel from "./turno.model.js";

/** Letra de los turnos: A1, A2, ... */
export const PREFIJO_TURNO = "A";

export function codigoTurno(numero: number): string {
  return `${PREFIJO_TURNO}${numero}`;
}

/**
 * Entrega el siguiente turno del día (la numeración vuelve a 1 cada día, en hora de Asunción) y lo
 * imprime. Si la impresora falla, el turno igual queda entregado: `impreso: false` y el front
 * muestra el número en pantalla.
 */
export async function sacarTurno(ahora = new Date()) {
  const dia = diaLocal(ahora);
  const turno = await entregar(dia);

  const codigo = codigoTurno(turno.numero);
  let impreso = true;
  try {
    await impresionService.imprimirTurno(codigo);
  } catch (err) {
    impreso = false;
    logger.error({ err, turnoId: turno.id, codigo }, "No se pudo imprimir el turno");
  }
  return { turno, codigo, impreso };
}

/** Intentos ante un deadlock de MySQL entre pedidos simultáneos (raro: la transacción es corta). */
const INTENTOS = 3;

async function entregar(dia: string) {
  return conReintentos("entregar un turno", () =>
    turnoModel.enTransaccion(async (tx) => {
      const numero = await turnoModel.siguienteNumero(tx, dia);
      return turnoModel.crear(tx, diaComoDate(dia), numero);
    }),
  );
}

/**
 * La PC llama al siguiente turno pendiente del día (el de menor número), que pasa a atendido.
 * `turno: null` si no hay pendientes. La PC tiene que existir y estar activa.
 */
export async function llamarSiguiente(pcId: number, ahora = new Date()) {
  await pcService.obtenerActiva(pcId);
  const dia = diaLocal(ahora);
  let turno: turnoModel.TurnoAtendido | null;
  try {
    turno = await conReintentos("llamar un turno", () =>
      turnoModel.enTransaccion((tx) => turnoModel.tomarSiguiente(tx, dia, pcId, ahora)),
    );
  } catch (err) {
    // La PC se borró entre la verificación y la toma: la FK lo rechaza y el turno sigue pendiente.
    if (esViolacionFk(err)) throw new NotFoundError("PC no encontrada");
    throw err;
  }
  const pendientes = await turnoModel.contarPendientes(diaComoDate(dia));
  return { turno, pendientes };
}

/** Lo que ve la PC: el último turno que llamó hoy y cuántos quedan pendientes. */
export async function atencion(pcId: number, ahora = new Date()) {
  await pcService.obtenerActiva(pcId);
  const fecha = diaComoDate(diaLocal(ahora));
  const [actual, pendientes] = await Promise.all([
    turnoModel.ultimoDePc(fecha, pcId),
    turnoModel.contarPendientes(fecha),
  ]);
  return { actual, pendientes };
}

/**
 * La PC vuelve a anunciar en la pantalla el último turno que llamó hoy (el cliente no se acercó). No
 * toma un turno nuevo. `turno: null` si la PC todavía no llamó ninguno hoy.
 */
export async function llamarNuevamente(pcId: number, ahora = new Date()) {
  await pcService.obtenerActiva(pcId);
  const ultimo = await turnoModel.ultimoDePc(diaComoDate(diaLocal(ahora)), pcId);
  if (!ultimo) return { turno: null };
  return { turno: await turnoModel.reanunciar(ultimo.id, ahora) };
}

/** Turnos que muestra la pantalla: el que se está llamando y los anteriores. */
export const TURNOS_EN_PANTALLA = 8;

/** Los últimos turnos anunciados hoy, el más reciente (el que se está llamando) primero. */
export function pantalla(ahora = new Date()) {
  return turnoModel.anunciadosDelDia(diaComoDate(diaLocal(ahora)), TURNOS_EN_PANTALLA);
}

/**
 * Lo que muestra la pantalla de turnos, tal cual lo reciben el front (GET /turnos/pantalla y el canal
 * en vivo) y el relay público. `anuncio`: marca (ms) del último anuncio de cada turno; la pantalla
 * anuncia los que tienen una marca mayor a la última que vio. `ahora`: cuándo se armó (ms), para que
 * tras un corte la pantalla no anuncie llamados viejos.
 */
export type EstadoPantalla = {
  turnos: { id: number; codigo: string; numero: number; pc_nombre: string | null; anuncio: number }[];
  ahora: number;
};

export async function estadoPantalla(ahora = new Date()): Promise<EstadoPantalla> {
  const turnos = await pantalla(ahora);
  return {
    turnos: turnos.map((t) => ({
      id: t.id,
      codigo: codigoTurno(t.numero),
      numero: t.numero,
      pc_nombre: t.pc?.nombre ?? null,
      anuncio: t.anunciadoEl?.getTime() ?? 0,
    })),
    ahora: ahora.getTime(),
  };
}


async function conReintentos<T>(operacion: string, fn: () => Promise<T>): Promise<T> {
  for (let intento = 1; ; intento++) {
    try {
      return await fn();
    } catch (err) {
      if (intento >= INTENTOS || !esConflictoTransaccion(err)) throw err;
      logger.warn({ intento }, `Conflicto al ${operacion}, se reintenta`);
    }
  }
}
