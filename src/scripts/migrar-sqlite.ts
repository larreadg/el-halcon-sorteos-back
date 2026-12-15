// Migración única de los datos del back PHP anterior (SQLite) a PostgreSQL.
//
//   npm run sqlite:migrar -- <ruta/el_halcon_sorteos.db> [--simular]
//
// - Requiere la base ya migrada (`prisma migrate deploy`) y sin clientes, cupones ni ciudades.
// - Conserva los ids: la serie impresa en los tickets sale del id del cupón.
// - Las fechas del back PHP son texto `Y-m-d H:i:s` en hora de Buenos Aires (UTC-3, sin horario de
//   verano): se guardan en UTC.
// - Todo en una transacción: si algo falla, no queda nada a medias. Con --simular valida y muestra
//   el resumen sin escribir.
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";

type FilaCliente = {
  id: number;
  nombres: string;
  apellidos: string;
  documento: string;
  telefono: string | null;
  ciudad: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
};
type FilaCupon = {
  id: number;
  cliente_id: number;
  monto_compra: number;
  cantidad_cupon: number;
  fecha_creacion: string;
};
type FilaParametro = { clave: string; valor: string; tipo: string };
type FilaCiudad = { id: number; ciudad: string; departamento: string };

const TIPOS = ["integer", "real", "text"] as const;
const LOTE = 1000;

const problemas: string[] = [];

function fecha(texto: string, donde: string): Date {
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(texto.trim());
  const valor = m ? new Date(`${m[1]}T${m[2]}-03:00`) : new Date(Number.NaN);
  if (Number.isNaN(valor.getTime())) problemas.push(`${donde}: fecha inválida "${texto}"`);
  return valor;
}

function texto(valor: string | null, max: number, donde: string): string | null {
  const limpio = valor?.trim() ?? "";
  if (limpio === "") return null;
  if (limpio.length > max) problemas.push(`${donde}: "${limpio}" supera ${max} caracteres`);
  return limpio;
}

function requerido(valor: string | null, max: number, donde: string): string {
  const limpio = texto(valor, max, donde);
  if (limpio === null) {
    problemas.push(`${donde}: vacío`);
    return "";
  }
  return limpio;
}

function enLotes<T>(filas: T[]): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < filas.length; i += LOTE) lotes.push(filas.slice(i, i + LOTE));
  return lotes;
}

async function main() {
  const [ruta, ...banderas] = process.argv.slice(2);
  const simular = banderas.includes("--simular");
  if (!ruta || !existsSync(ruta)) {
    console.error("Uso: npm run sqlite:migrar -- <ruta/el_halcon_sorteos.db> [--simular]");
    process.exitCode = 1;
    return;
  }

  const sqlite = new DatabaseSync(ruta, { readOnly: true });
  const clientesSqlite = sqlite.prepare("SELECT * FROM cliente ORDER BY id").all() as unknown as FilaCliente[];
  const cuponesSqlite = sqlite.prepare("SELECT * FROM cupon ORDER BY id").all() as unknown as FilaCupon[];
  const parametrosSqlite = sqlite.prepare("SELECT * FROM parametro").all() as unknown as FilaParametro[];
  const ciudadesSqlite = sqlite.prepare("SELECT * FROM ciudad ORDER BY id").all() as unknown as FilaCiudad[];
  sqlite.close();

  const clientes = clientesSqlite.map((c) => {
    const donde = `cliente ${c.id}`;
    return {
      id: c.id,
      nombres: requerido(c.nombres, 100, `${donde} nombres`),
      apellidos: requerido(c.apellidos, 100, `${donde} apellidos`),
      documento: requerido(c.documento, 20, `${donde} documento`),
      telefono: texto(c.telefono, 20, `${donde} telefono`),
      ciudad: texto(c.ciudad, 100, `${donde} ciudad`),
      creadoEl: fecha(c.fecha_creacion, `${donde} fecha_creacion`),
      modificadoEl: fecha(c.fecha_actualizacion, `${donde} fecha_actualizacion`),
    };
  });

  let montosRedondeados = 0;
  const cupones = cuponesSqlite.map((c) => {
    const donde = `cupon ${c.id}`;
    const monto = new Prisma.Decimal(c.monto_compra);
    if (!monto.isInteger()) montosRedondeados++;
    return {
      id: c.id,
      clienteId: c.cliente_id,
      montoCompra: monto.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP),
      cantidadCupon: c.cantidad_cupon,
      creadoEl: fecha(c.fecha_creacion, `${donde} fecha_creacion`),
    };
  });

  const parametros = parametrosSqlite.map((p) => {
    const tipo = TIPOS.find((t) => t === p.tipo);
    if (!tipo) problemas.push(`parametro ${p.clave}: tipo "${p.tipo}" desconocido`);
    return { clave: p.clave, valor: p.valor, tipo: tipo ?? "text" };
  });

  const ciudades = ciudadesSqlite.map((c) => ({
    id: c.id,
    ciudad: requerido(c.ciudad, 100, `ciudad ${c.id} ciudad`),
    departamento: requerido(c.departamento, 100, `ciudad ${c.id} departamento`),
  }));

  const [clientesPg, cuponesPg, ciudadesPg] = await Promise.all([
    prisma.cliente.count(),
    prisma.cupon.count(),
    prisma.ciudad.count(),
  ]);
  if (clientesPg + cuponesPg + ciudadesPg > 0) {
    problemas.push(
      `PostgreSQL ya tiene datos (clientes: ${clientesPg}, cupones: ${cuponesPg}, ciudades: ${ciudadesPg}): la migración es sobre una base vacía`,
    );
  }

  const sumaMontos = cupones.reduce((s, c) => s.plus(c.montoCompra), new Prisma.Decimal(0));
  const sumaCupones = cupones.reduce((s, c) => s + c.cantidadCupon, 0);

  console.log("SQLite →");
  console.log(`  clientes:   ${clientes.length}`);
  console.log(`  cupones:    ${cupones.length} (monto total ${sumaMontos.toFixed(0)}, ${sumaCupones} cupones)`);
  console.log(`  parámetros: ${parametros.map((p) => `${p.clave}=${p.valor}`).join(", ") || "-"}`);
  console.log(`  ciudades:   ${ciudades.length}`);
  if (montosRedondeados > 0) console.log(`  aviso: ${montosRedondeados} montos con decimales se redondean al guaraní`);

  if (problemas.length > 0) {
    console.error(`\n${problemas.length} problema(s); no se migra nada:`);
    for (const p of problemas.slice(0, 50)) console.error(`  - ${p}`);
    if (problemas.length > 50) console.error(`  ... y ${problemas.length - 50} más`);
    process.exitCode = 1;
    return;
  }
  if (simular) {
    console.log("\n--simular: sin problemas, no se escribió nada.");
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      for (const p of parametros) {
        await tx.parametro.upsert({ where: { clave: p.clave }, create: p, update: { valor: p.valor, tipo: p.tipo } });
      }
      for (const lote of enLotes(ciudades)) await tx.ciudad.createMany({ data: lote });
      for (const lote of enLotes(clientes)) await tx.cliente.createMany({ data: lote });
      for (const lote of enLotes(cupones)) await tx.cupon.createMany({ data: lote });

      // Los ids se insertaron explícitos: las secuencias siguen desde el mayor.
      for (const tabla of ["cliente", "cupon", "ciudad"] as const) {
        await tx.$executeRawUnsafe(
          `SELECT setval(pg_get_serial_sequence('${tabla}', 'id'), COALESCE((SELECT MAX(id) FROM "${tabla}"), 0) + 1, false)`,
        );
      }

      // Verificación dentro de la transacción: si no coincide, se deshace todo.
      const [nClientes, nCupones, nCiudades, totales] = await Promise.all([
        tx.cliente.count(),
        tx.cupon.count(),
        tx.ciudad.count(),
        tx.cupon.aggregate({ _sum: { montoCompra: true, cantidadCupon: true } }),
      ]);
      const montoPg = totales._sum.montoCompra ?? new Prisma.Decimal(0);
      const cuponesPgTotal = totales._sum.cantidadCupon ?? 0;
      if (
        nClientes !== clientes.length ||
        nCupones !== cupones.length ||
        nCiudades !== ciudades.length ||
        !montoPg.equals(sumaMontos) ||
        cuponesPgTotal !== sumaCupones
      ) {
        throw new Error("La verificación posterior no coincide con SQLite; se deshace la migración");
      }
    },
    { timeout: 120_000, maxWait: 10_000 },
  );

  console.log("\nMigración completa y verificada.");
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
