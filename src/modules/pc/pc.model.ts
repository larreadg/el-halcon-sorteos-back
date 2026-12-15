import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import type { ActualizarPcInput, CrearPcInput } from "./pc.schema.js";

export const pcSelect = {
  id: true,
  nombre: true,
  activa: true,
  creadoEl: true,
  modificadoEl: true,
} satisfies Prisma.PcSelect;

export type PcRegistro = Prisma.PcGetPayload<{ select: typeof pcSelect }>;

export function obtener(id: number) {
  return prisma.pc.findUnique({ where: { id }, select: pcSelect });
}

export function listar() {
  return prisma.pc.findMany({ select: pcSelect, orderBy: { nombre: "asc" } });
}

/** La PC con ese nombre, salvo `exceptoId` (para validar el nombre al editar). */
export function buscarPorNombre(nombre: string, exceptoId?: number) {
  return prisma.pc.findFirst({
    where: { nombre, ...(exceptoId === undefined ? {} : { id: { not: exceptoId } }) },
    select: { id: true },
  });
}

export function crear(datos: CrearPcInput) {
  return prisma.pc.create({ data: datos, select: pcSelect });
}

/** `null` si no existe. */
export async function actualizar(id: number, datos: ActualizarPcInput) {
  const { count } = await prisma.pc.updateMany({ where: { id }, data: datos });
  if (count === 0) return null;
  return prisma.pc.findUnique({ where: { id }, select: pcSelect });
}

export function cantidadTurnos(id: number) {
  return prisma.turno.count({ where: { pcId: id } });
}

/** `false` si no existe. */
export async function eliminar(id: number): Promise<boolean> {
  const { count } = await prisma.pc.deleteMany({ where: { id } });
  return count > 0;
}
