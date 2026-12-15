import { Prisma } from "../generated/prisma/client.js";

/**
 * Violación de una restricción única (P2002). Los services la traducen a su error de dominio
 * cuando dos altas concurrentes pasan la verificación previa con el mismo valor.
 */
export function esViolacionUnicidad(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/** Deadlock o conflicto de escritura (P2034): la transacción se puede reintentar. */
export function esConflictoTransaccion(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034";
}

/** Violación de una clave foránea (P2003): por ejemplo, borrar una fila que otra referencia. */
export function esViolacionFk(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003";
}
