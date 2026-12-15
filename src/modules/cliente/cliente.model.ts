import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import type { ActualizarClienteInput } from "./cliente.schema.js";

export const clienteSelect = {
  id: true,
  nombres: true,
  apellidos: true,
  documento: true,
  telefono: true,
  ciudad: true,
  creadoEl: true,
  modificadoEl: true,
} satisfies Prisma.ClienteSelect;

export type ClienteRegistro = Prisma.ClienteGetPayload<{ select: typeof clienteSelect }>;

export function buscarPorDocumento(documento: string) {
  return prisma.cliente.findUnique({ where: { documento }, select: clienteSelect });
}

export async function existe(id: number): Promise<boolean> {
  return (await prisma.cliente.count({ where: { id } })) > 0;
}

/**
 * Alta desde el registro de personas. `upsert`: si dos búsquedas simultáneas del mismo documento
 * llegan a la vez, la segunda devuelve el cliente que creó la primera en lugar de fallar.
 */
export function crearDesdeRegistro(documento: string, nombres: string, apellidos: string) {
  return prisma.cliente.upsert({
    where: { documento },
    create: { documento, nombres, apellidos },
    update: {},
    select: clienteSelect,
  });
}

/** `null` si no existe. */
export async function actualizar(id: number, datos: ActualizarClienteInput) {
  const { count } = await prisma.cliente.updateMany({ where: { id }, data: datos });
  if (count === 0) return null;
  return prisma.cliente.findUnique({ where: { id }, select: clienteSelect });
}
