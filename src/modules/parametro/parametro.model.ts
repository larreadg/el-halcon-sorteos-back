import { prisma } from "../../lib/prisma.js";

export function buscarPorClaves(claves: string[]) {
  return prisma.parametro.findMany({ where: { clave: { in: claves } }, select: { clave: true, valor: true } });
}
