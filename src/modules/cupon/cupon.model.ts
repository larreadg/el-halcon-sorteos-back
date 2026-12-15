import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";

export const cuponSelect = {
  id: true,
  clienteId: true,
  montoCompra: true,
  cantidadCupon: true,
  creadoEl: true,
} satisfies Prisma.CuponSelect;

export type CuponRegistro = Prisma.CuponGetPayload<{ select: typeof cuponSelect }>;

export function crear(clienteId: number, montoCompra: Prisma.Decimal, cantidadCupon: number) {
  return prisma.cupon.create({ data: { clienteId, montoCompra, cantidadCupon }, select: cuponSelect });
}

/** El cupón con los datos del cliente que van en el ticket. `null` si no existe. */
export function buscarParaImpresion(id: number) {
  return prisma.cupon.findUnique({
    where: { id },
    select: {
      ...cuponSelect,
      cliente: { select: { nombres: true, apellidos: true, documento: true, ciudad: true, telefono: true } },
    },
  });
}

export type CuponParaImpresion = NonNullable<Awaited<ReturnType<typeof buscarParaImpresion>>>;
