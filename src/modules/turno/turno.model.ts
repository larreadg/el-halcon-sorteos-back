import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";

export const turnoSelect = {
  id: true,
  fecha: true,
  numero: true,
  creadoEl: true,
} satisfies Prisma.TurnoSelect;

export type TurnoRegistro = Prisma.TurnoGetPayload<{ select: typeof turnoSelect }>;

/** Un turno ya llamado por una PC. */
export const turnoAtendidoSelect = {
  id: true,
  fecha: true,
  numero: true,
  atendidoEl: true,
  anunciadoEl: true,
  pc: { select: { id: true, nombre: true } },
} satisfies Prisma.TurnoSelect;

export type TurnoAtendido = Prisma.TurnoGetPayload<{ select: typeof turnoAtendidoSelect }>;

type Tx = Prisma.TransactionClient;

/**
 * Siguiente número del día `dia` (`YYYY-MM-DD`), de forma atómica: el primero del día crea el contador
 * en 1; los demás lo incrementan. El INSERT ... ON DUPLICATE KEY UPDATE deja la fila bloqueada hasta el
 * fin de la transacción: dos pedidos simultáneos quedan en fila y nunca reciben el mismo número.
 * El día va como texto (no `Date`) para que ninguna zona horaria lo corra.
 */
export async function siguienteNumero(tx: Tx, dia: string): Promise<number> {
  await tx.$executeRaw`
    INSERT INTO turno_contador (fecha, ultimo) VALUES (${dia}, 1)
    ON DUPLICATE KEY UPDATE ultimo = ultimo + 1`;
  const [fila] = await tx.$queryRaw<{ ultimo: number }[]>`
    SELECT ultimo FROM turno_contador WHERE fecha = ${dia}`;
  if (!fila) throw new Error("El contador de turnos no devolvió un número");
  return Number(fila.ultimo);
}

export async function crear(tx: Tx, fecha: Date, numero: number): Promise<TurnoRegistro> {
  return tx.turno.create({ data: { fecha, numero }, select: turnoSelect });
}

/**
 * Toma el pendiente de menor número del día y lo marca atendido por la PC. `null` si no hay
 * pendientes. FOR UPDATE SKIP LOCKED: si otra PC está tomando el mismo turno en ese instante, esta
 * salta al siguiente en lugar de esperar, así dos PCs nunca llaman al mismo turno.
 */
export async function tomarSiguiente(tx: Tx, dia: string, pcId: number, ahora: Date): Promise<TurnoAtendido | null> {
  const [fila] = await tx.$queryRaw<{ id: number }[]>`
    SELECT id FROM turno
    WHERE fecha = ${dia} AND estado = 'pendiente'
    ORDER BY numero
    LIMIT 1
    FOR UPDATE SKIP LOCKED`;
  if (!fila) return null;
  return tx.turno.update({
    where: { id: Number(fila.id) },
    data: { estado: "atendido", pcId, atendidoEl: ahora, anunciadoEl: ahora },
    select: turnoAtendidoSelect,
  });
}

export function contarPendientes(fecha: Date): Promise<number> {
  return prisma.turno.count({ where: { fecha, estado: "pendiente" } });
}

/** Último turno que llamó la PC en el día, o `null`. */
export function ultimoDePc(fecha: Date, pcId: number): Promise<TurnoAtendido | null> {
  return prisma.turno.findFirst({
    where: { fecha, pcId, estado: "atendido" },
    orderBy: { atendidoEl: "desc" },
    select: turnoAtendidoSelect,
  });
}

/** Vuelve a anunciar el turno en la pantalla (la PC lo llama nuevamente). */
export function reanunciar(id: number, ahora: Date): Promise<TurnoAtendido> {
  return prisma.turno.update({ where: { id }, data: { anunciadoEl: ahora }, select: turnoAtendidoSelect });
}

/** Los últimos `limite` turnos anunciados en el día, el más reciente primero. */
export function anunciadosDelDia(fecha: Date, limite: number): Promise<TurnoAtendido[]> {
  return prisma.turno.findMany({
    where: { fecha, anunciadoEl: { not: null } },
    orderBy: { anunciadoEl: "desc" },
    take: limite,
    select: turnoAtendidoSelect,
  });
}

/** Para las transacciones del service: un único punto de entrada a Prisma. */
export function enTransaccion<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn);
}
