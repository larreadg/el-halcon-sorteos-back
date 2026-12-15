import { prisma } from "../../lib/prisma.js";

/** `true` si la base responde. */
export async function baseResponde(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
