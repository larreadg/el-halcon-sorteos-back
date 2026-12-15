import { prisma } from "../../lib/prisma.js";

export function listar() {
  return prisma.ciudad.findMany({
    select: { id: true, ciudad: true, departamento: true },
    orderBy: { ciudad: "asc" },
  });
}
