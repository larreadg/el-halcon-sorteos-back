// Carga los parámetros del sorteo que falten, con sus valores iniciales. Idempotente: no pisa los
// que ya existen. Correr después de `prisma migrate deploy`.
import { prisma } from "../lib/prisma.js";
import { PARAMETROS_INICIALES } from "../modules/parametro/parametro.service.js";

async function main() {
  for (const { clave, valor, tipo } of PARAMETROS_INICIALES) {
    const existente = await prisma.parametro.findUnique({ where: { clave } });
    if (existente) {
      console.log(`= ${clave}: ${existente.valor} (ya existía)`);
      continue;
    }
    await prisma.parametro.create({ data: { clave, valor, tipo } });
    console.log(`+ ${clave}: ${valor}`);
  }
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
