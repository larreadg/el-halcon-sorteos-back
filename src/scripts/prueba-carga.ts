// Prueba de carga y concurrencia de punta a punta: varias PCs y kioscos contra el front (HTTPS + proxy
// /api), como desde la red. SOLO contra una base de desarrollo o de prueba: crea PCs ("carga-...") y
// turnos del día que quedan en la base.
//
//   npm run prueba:carga -- --url https://192.168.100.26:4200/api --ca ../certificados/el-halcon-ca.crt \
//     --base-de-prueba [--pcs 8] [--kioscos 3] [--segundos 20] [--rafaga 100] [--documento 1111111]
//
// Verifica invariantes (cada turno entregado una sola vez, ninguno perdido, ningún 5xx, conflictos
// resueltos con 409) y termina con código 1 si alguna falla.

import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { parseArgs } from "node:util";

const { values: op } = parseArgs({
  options: {
    url: { type: "string", default: "http://127.0.0.1:8000" },
    ca: { type: "string" },
    pcs: { type: "string", default: "8" },
    kioscos: { type: "string", default: "3" },
    segundos: { type: "string", default: "20" },
    rafaga: { type: "string", default: "100" },
    documento: { type: "string" },
    "base-de-prueba": { type: "boolean", default: false },
  },
});

if (!op["base-de-prueba"]) {
  console.error("Esta prueba crea PCs y turnos que quedan en la base. Confirmá que es una base de prueba con --base-de-prueba.");
  process.exit(1);
}

const BASE = op.url.replace(/\/$/, "");
const CA = op.ca ? readFileSync(op.ca) : undefined;
const N_PCS = Number(op.pcs);
const N_KIOSCOS = Number(op.kioscos);
const SEGUNDOS = Number(op.segundos);
const RAFAGA = Number(op.rafaga);
const CORRIDA = Date.now().toString(36);

// ─── Cliente HTTP: un agente por "PC" (6 conexiones, como un navegador) ──────────────────────────────
type Respuesta<T = unknown> = { status: number; body: { code: number; message: string; data: T } };
type Agente = http.Agent | https.Agent;

function nuevoAgente(): Agente {
  return BASE.startsWith("https")
    ? new https.Agent({ keepAlive: true, maxSockets: 6, ca: CA })
    : new http.Agent({ keepAlive: true, maxSockets: 6 });
}

const latencias = new Map<string, number[]>();
const cincoXX: string[] = [];

function pedir<T = unknown>(agente: Agente, metodo: string, ruta: string, cuerpo?: unknown): Promise<Respuesta<T>> {
  const url = new URL(BASE + ruta);
  const datos = cuerpo === undefined ? undefined : Buffer.from(JSON.stringify(cuerpo));
  const modulo = url.protocol === "https:" ? https : http;
  const clave = `${metodo} ${ruta.replace(/\d+/g, ":n").replace(/\?.*/, "")}`;
  const inicio = performance.now();
  return new Promise((resolve, reject) => {
    const req = modulo.request(
      url,
      {
        method: metodo,
        agent: agente,
        headers: datos ? { "Content-Type": "application/json", "Content-Length": datos.length } : {},
      },
      (res) => {
        const partes: Buffer[] = [];
        res.on("data", (d: Buffer) => partes.push(d));
        res.on("end", () => {
          const ms = performance.now() - inicio;
          (latencias.get(clave) ?? latencias.set(clave, []).get(clave)!).push(ms);
          const status = res.statusCode ?? 0;
          const texto = Buffer.concat(partes).toString("utf8");
          if (status >= 500) cincoXX.push(`${clave} → ${status} ${texto.slice(0, 120)}`);
          try {
            resolve({ status, body: JSON.parse(texto) as Respuesta<T>["body"] });
          } catch {
            reject(new Error(`${clave}: respuesta no JSON (${status}): ${texto.slice(0, 120)}`));
          }
        });
      },
    );
    req.on("error", reject);
    if (datos) req.write(datos);
    req.end();
  });
}

// ─── Resultados ───────────────────────────────────────────────────────────────────────────────────
const fallas: string[] = [];
function verificar(condicion: boolean, descripcion: string, detalle = ""): void {
  console.log(`  ${condicion ? "✔" : "✘"} ${descripcion}${detalle ? ` — ${detalle}` : ""}`);
  if (!condicion) fallas.push(`${descripcion}${detalle ? ` (${detalle})` : ""}`);
}
const contar = (xs: number[]) =>
  xs.reduce<Record<number, number>>((acc, s) => ((acc[s] = (acc[s] ?? 0) + 1), acc), {});
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const azar = (min: number, max: number) => min + Math.random() * (max - min);

interface Pc { id: number; nombre: string; activa: boolean }
interface TurnoNuevo { id: number; codigo: string; numero: number; fecha: string; impreso: boolean }
interface TurnoLlamado { id: number; codigo: string; numero: number; pc_id: number | null }
interface Siguiente { turno: TurnoLlamado | null; pendientes: number }
interface Atencion { actual: TurnoLlamado | null; pendientes: number }

const admin = nuevoAgente();

async function crearPc(nombre: string): Promise<Pc> {
  const r = await pedir<Pc>(admin, "POST", "/turnos/pcs", { nombre });
  if (r.status !== 201) throw new Error(`No se pudo crear la PC ${nombre}: ${r.status} ${r.body.message}`);
  return r.body.data;
}

/** Saca y deja tomados todos los pendientes del día (para arrancar cada escenario desde cero). */
async function vaciarPendientes(pc: Pc): Promise<number> {
  let n = 0;
  for (;;) {
    const r = await pedir<Siguiente>(admin, "POST", "/turnos/siguiente", { pc_id: pc.id });
    if (r.status !== 200) throw new Error(`vaciar: ${r.status} ${r.body.message}`);
    if (!r.body.data.turno) return n;
    n++;
  }
}

// ─── Escenarios ───────────────────────────────────────────────────────────────────────────────────
async function escenarioSalud() {
  console.log("\n1. Conexión");
  const r = await pedir<{ database: string }>(admin, "GET", "/health");
  verificar(r.status === 200 && r.body.data.database === "ok", "GET /health por la URL de la red", `${BASE}`);
}

async function escenarioPcsConcurrentes(): Promise<Pc[]> {
  console.log(`\n2. Alta de PCs: ${N_PCS} distintas a la vez y 10 con el mismo nombre a la vez`);
  const pcs = await Promise.all(Array.from({ length: N_PCS }, (_, i) => crearPc(`carga-${CORRIDA}-${i + 1}`)));
  verificar(new Set(pcs.map((p) => p.id)).size === N_PCS, `${N_PCS} PCs creadas con ids distintos`);

  const mismo = `carga-${CORRIDA}-dup`;
  const rs = await Promise.all(Array.from({ length: 10 }, () => pedir<Pc>(admin, "POST", "/turnos/pcs", { nombre: mismo })));
  const c = contar(rs.map((r) => r.status));
  verificar(c[201] === 1 && c[409] === 9, "mismo nombre: 1 creada y 9 rechazadas con 409", JSON.stringify(c));

  const a = await crearPc(`carga-${CORRIDA}-ren-a`);
  const b = await crearPc(`carga-${CORRIDA}-ren-b`);
  const destino = `carga-${CORRIDA}-renombrada`;
  const rr = await Promise.all([a, b, a, b].map((p) => pedir(admin, "PUT", `/turnos/pcs/${p.id}`, { nombre: destino, activa: true })));
  const okRen = rr.filter((r) => r.status === 200);
  const pcsConDestino = new Set(
    okRen.map((r) => (r.body.data as Pc).id),
  );
  verificar(
    pcsConDestino.size === 1 && rr.every((r) => r.status === 200 || r.status === 409),
    "dos PCs renombradas al mismo nombre a la vez: queda una sola con ese nombre, la otra 409",
    JSON.stringify(contar(rr.map((r) => r.status))),
  );
  return pcs;
}

async function escenarioRafaga(pcs: Pc[]) {
  console.log(`\n3. Ráfaga: ${RAFAGA} turnos a la vez desde ${N_KIOSCOS} kioscos`);
  await vaciarPendientes(pcs[0]!);
  const kioscos = Array.from({ length: N_KIOSCOS }, nuevoAgente);
  const rs = await Promise.all(
    Array.from({ length: RAFAGA }, (_, i) => pedir<TurnoNuevo>(kioscos[i % N_KIOSCOS]!, "POST", "/turnos")),
  );
  const c = contar(rs.map((r) => r.status));
  verificar(c[201] === RAFAGA, `los ${RAFAGA} pedidos devolvieron 201`, JSON.stringify(c));
  const numeros = rs.filter((r) => r.status === 201).map((r) => r.body.data.numero).sort((x, y) => x - y);
  verificar(new Set(numeros).size === numeros.length, "ningún número repetido");
  const consecutivos = numeros.every((n, i) => i === 0 || n === numeros[i - 1]! + 1);
  verificar(consecutivos, "números consecutivos, sin huecos", `A${numeros[0]}..A${numeros.at(-1)}`);
  verificar(new Set(rs.map((r) => r.body.data.fecha)).size === 1, "todos del mismo día", rs[0]?.body.data.fecha);

  // Las PCs se reparten la ráfaga a la vez.
  const agentes = pcs.map(nuevoAgente);
  const tomados: { pc: number; turno: TurnoLlamado }[] = [];
  await Promise.all(
    pcs.map(async (pc, i) => {
      for (;;) {
        const r = await pedir<Siguiente>(agentes[i]!, "POST", "/turnos/siguiente", { pc_id: pc.id });
        if (r.status !== 200) throw new Error(`siguiente ${r.status} ${r.body.message}`);
        if (!r.body.data.turno) return;
        tomados.push({ pc: pc.id, turno: r.body.data.turno });
      }
    }),
  );
  const ids = tomados.map((t) => t.turno.id);
  verificar(new Set(ids).size === ids.length, `${N_PCS} PCs a la vez: ningún turno llamado por dos PCs`, `${ids.length} llamados`);
  const emitidos = new Set(rs.map((r) => r.body.data.id));
  verificar(ids.length === emitidos.size && ids.every((id) => emitidos.has(id)), "todos los turnos de la ráfaga fueron llamados, ninguno perdido");
  verificar(tomados.every((t) => t.turno.pc_id === t.pc), "cada turno quedó a nombre de la PC que lo llamó");
  const porPc = contar(tomados.map((t) => t.pc));
  console.log(`    reparto por PC: ${Object.values(porPc).join(" / ")}`);
}

async function escenarioLlamadoSimultaneo(pcs: Pc[]) {
  const rondas = 20;
  console.log(`\n4. Llamado simultáneo: ${rondas} rondas en que las ${N_PCS} PCs tocan "siguiente" en el mismo instante`);
  await vaciarPendientes(pcs[0]!);
  const agentes = pcs.map(nuevoAgente);
  let sinTurno = 0;
  let repetidos = 0;
  for (let i = 0; i < rondas; i++) {
    // El doble de pendientes que de PCs: ninguna debería quedarse sin turno.
    await Promise.all(Array.from({ length: N_PCS * 2 }, () => pedir(admin, "POST", "/turnos")));
    const rs = await Promise.all(pcs.map((pc, j) => pedir<Siguiente>(agentes[j]!, "POST", "/turnos/siguiente", { pc_id: pc.id })));
    const turnos = rs.map((r) => r.body.data.turno);
    sinTurno += turnos.filter((x) => !x).length;
    const ids = turnos.filter((x) => x).map((x) => x!.id);
    repetidos += ids.length - new Set(ids).size;
    await vaciarPendientes(pcs[0]!);
  }
  verificar(repetidos === 0, "ninguna PC recibió el mismo turno que otra");
  verificar(sinTurno === 0, "con turnos pendientes, ninguna PC recibió \"no hay turnos\"", `${sinTurno} de ${rondas * N_PCS} llamados sin turno`);
}

async function escenarioMixto(pcs: Pc[]) {
  console.log(`\n5. Uso mixto durante ${SEGUNDOS}s: ${N_KIOSCOS} kioscos sacando turnos y ${N_PCS} PCs llamando y refrescando`);
  await vaciarPendientes(pcs[0]!);
  const fin = Date.now() + SEGUNDOS * 1000;
  const emitidos = new Map<number, TurnoNuevo>();
  const tomados: { pc: number; turno: TurnoLlamado }[] = [];
  const inconsistencias: string[] = [];
  let emitiendo = true;

  const kioscos = Array.from({ length: N_KIOSCOS }, async () => {
    const ag = nuevoAgente();
    while (Date.now() < fin) {
      const r = await pedir<TurnoNuevo>(ag, "POST", "/turnos");
      if (r.status === 201) emitidos.set(r.body.data.id, r.body.data);
      await espera(azar(20, 250));
    }
  });

  const puestos = pcs.map(async (pc) => {
    const ag = nuevoAgente();
    let ultimo: TurnoLlamado | null = null;
    // Refresco de la pantalla (en la app es cada 5 s; acá mucho más seguido para cargar).
    const refresco = (async () => {
      while (emitiendo) {
        const r = await pedir<Atencion>(ag, "GET", `/turnos/atencion?pc_id=${pc.id}`);
        if (r.status !== 200) inconsistencias.push(`atencion ${pc.id}: ${r.status}`);
        await espera(azar(100, 400));
      }
    })();
    for (;;) {
      const r = await pedir<Siguiente>(ag, "POST", "/turnos/siguiente", { pc_id: pc.id });
      if (r.status !== 200) {
        inconsistencias.push(`siguiente ${pc.id}: ${r.status} ${r.body.message}`);
        continue;
      }
      const t = r.body.data.turno;
      if (t) {
        tomados.push({ pc: pc.id, turno: t });
        if (ultimo && t.numero <= ultimo.numero) inconsistencias.push(`PC ${pc.id} llamó A${t.numero} después de A${ultimo.numero}`);
        ultimo = t;
        // Lo que ve la pantalla tiene que ser lo que acaba de llamar.
        const a = await pedir<Atencion>(ag, "GET", `/turnos/atencion?pc_id=${pc.id}`);
        if (a.body.data.actual?.id !== t.id) inconsistencias.push(`atencion de PC ${pc.id} muestra ${a.body.data.actual?.codigo} y llamó ${t.codigo}`);
        await espera(azar(30, 300)); // "atendiendo"
      } else if (!emitiendo) {
        break;
      } else {
        await espera(azar(50, 200));
      }
    }
    await refresco;
  });

  await Promise.all(kioscos);
  emitiendo = false;
  await Promise.all(puestos);

  const ids = tomados.map((t) => t.turno.id);
  console.log(`    ${emitidos.size} turnos sacados, ${ids.length} llamados`);
  verificar(emitidos.size > 0, "se sacaron turnos durante la prueba");
  verificar(new Set(ids).size === ids.length, "ningún turno llamado dos veces");
  const sinLlamar = [...emitidos.keys()].filter((id) => !ids.includes(id));
  verificar(sinLlamar.length === 0, "ningún turno quedó sin llamar", sinLlamar.length ? `${sinLlamar.length} pendientes` : "");
  verificar(ids.every((id) => emitidos.has(id)), "no se llamó ningún turno que no se haya sacado");
  const numeros = [...emitidos.values()].map((t) => t.numero).sort((x, y) => x - y);
  verificar(numeros.every((n, i) => i === 0 || n === numeros[i - 1]! + 1), "números del kiosco consecutivos y sin repetir");
  verificar(inconsistencias.length === 0, "cada PC llama en orden creciente y su pantalla muestra lo que llamó",
    inconsistencias.slice(0, 3).join("; "));
  const final = await pedir<Atencion>(admin, "GET", `/turnos/atencion?pc_id=${pcs[0]!.id}`);
  verificar(final.body.data.pendientes === 0, "al final quedan 0 pendientes", String(final.body.data.pendientes));
}

async function escenarioReglasPc(pcs: Pc[]) {
  console.log("\n6. Reglas de las PCs bajo concurrencia");
  // PC inactiva
  const pc = pcs.at(-1)!;
  await pedir(admin, "POST", "/turnos");
  const des = await pedir(admin, "PUT", `/turnos/pcs/${pc.id}`, { nombre: pc.nombre, activa: false });
  verificar(des.status === 200, "desactivar una PC");
  const [s, a] = await Promise.all([
    pedir(admin, "POST", "/turnos/siguiente", { pc_id: pc.id }),
    pedir(admin, "GET", `/turnos/atencion?pc_id=${pc.id}`),
  ]);
  verificar(s.status === 409 && a.status === 409, "una PC inactiva no puede llamar ni ver turnos (409)", `${s.status}/${a.status}`);
  const r404 = await pedir(admin, "POST", "/turnos/siguiente", { pc_id: 99_999_999 });
  verificar(r404.status === 404, "PC inexistente → 404");
  const malos = await Promise.all([{}, { pc_id: "x" }, { pc_id: -1 }, { pc_id: 1.5 }].map((b) => pedir(admin, "POST", "/turnos/siguiente", b)));
  verificar(malos.every((r) => r.status === 400), "pc_id faltante o inválido → 400", JSON.stringify(contar(malos.map((r) => r.status))));

  // Una PC con turnos no se borra
  const conTurnos = pcs[0]!;
  const del = await pedir(admin, "DELETE", `/turnos/pcs/${conTurnos.id}`);
  verificar(del.status === 409, "borrar una PC que ya atendió turnos → 409");

  // Carrera: se borra una PC nueva mientras ella misma llama turnos.
  for (let i = 0; i < 10; i++) await pedir(admin, "POST", "/turnos");
  let consistentes = 0;
  const rondas = 10;
  for (let i = 0; i < rondas; i++) {
    const nueva = await crearPc(`carga-${CORRIDA}-carrera-${i}`);
    const ops = await Promise.all([
      pedir(admin, "DELETE", `/turnos/pcs/${nueva.id}`),
      ...Array.from({ length: 3 }, () => pedir<Siguiente>(admin, "POST", "/turnos/siguiente", { pc_id: nueva.id })),
    ]);
    const [borrado, ...llamadas] = ops;
    const llamo = llamadas.some((r) => r.status === 200 && (r.body.data as Siguiente).turno);
    const sinErrores = ops.every((r) => r.status < 500);
    // Si llegó a llamar un turno, la PC no se puede haber borrado; si se borró, ninguna llamada tomó turno.
    if (sinErrores && (borrado!.status === 200 ? !llamo : borrado!.status === 409 && llamo)) consistentes++;
    else console.log(`    ronda ${i}: delete ${borrado!.status}, llamadas ${llamadas.map((r) => r.status).join(",")}, llamó=${llamo}`);
  }
  verificar(consistentes === rondas, "borrar una PC mientras llama turnos: o se borra sin turnos, o se rechaza con 409", `${consistentes}/${rondas}`);
  await vaciarPendientes(pcs[0]!);
}

async function escenarioCupones() {
  if (!op.documento) {
    console.log("\n7. Cupones: omitido (pasar --documento de un cliente existente)");
    return;
  }
  console.log(`\n7. Sorteo: 30 cupones a la vez para el mismo cliente y 20 búsquedas a la vez`);
  const ag = nuevoAgente();
  const busquedas = await Promise.all(Array.from({ length: 20 }, () => pedir<{ id: number }>(ag, "GET", `/clientes/documento/${op.documento}`)));
  verificar(busquedas.every((r) => r.status === 200), "20 búsquedas simultáneas del mismo documento → 200",
    JSON.stringify(contar(busquedas.map((r) => r.status))));
  const id = busquedas[0]!.body.data.id;
  const rs = await Promise.all(
    Array.from({ length: 30 }, (_, i) => pedir<{ id: number; cantidad_cupon: number }>(ag, "POST", `/clientes/${id}/cupones`, { monto_compra: 5000 * (i + 1) })),
  );
  verificar(rs.every((r) => r.status === 201), "30 compras simultáneas → 201", JSON.stringify(contar(rs.map((r) => r.status))));
  verificar(new Set(rs.map((r) => r.body.data.id)).size === 30, "30 cupones con ids distintos (serie impresa única)");
  verificar(rs.every((r, i) => r.body.data.cantidad_cupon === i + 1), "cantidad de cupones correcta en cada compra");
}

function resumenLatencias() {
  console.log("\nLatencias (ms):          pedidos    p50    p95    máx");
  for (const [clave, xs] of [...latencias].sort()) {
    const s = [...xs].sort((a, b) => a - b);
    const p = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))]!.toFixed(0).padStart(6);
    console.log(`  ${clave.padEnd(26)}${String(s.length).padStart(5)} ${p(0.5)} ${p(0.95)} ${s.at(-1)!.toFixed(0).padStart(6)}`);
  }
}

// ─── Principal ────────────────────────────────────────────────────────────────────────────────────
console.log(`Prueba de carga contra ${BASE} (corrida ${CORRIDA})`);
const inicio = Date.now();
try {
  await escenarioSalud();
  const pcs = await escenarioPcsConcurrentes();
  await escenarioRafaga(pcs);
  await escenarioLlamadoSimultaneo(pcs);
  await escenarioMixto(pcs);
  await escenarioReglasPc(pcs);
  await escenarioCupones();
} catch (err) {
  fallas.push(`la prueba se cortó: ${err instanceof Error ? err.message : String(err)}`);
  console.error(err);
}
console.log();
verificar(cincoXX.length === 0, "ninguna respuesta 5xx", cincoXX.slice(0, 3).join("; "));
resumenLatencias();
console.log(`\n${fallas.length === 0 ? "TODO OK" : `${fallas.length} FALLA(S)`} en ${((Date.now() - inicio) / 1000).toFixed(1)}s`);
for (const f of fallas) console.log(`  - ${f}`);
process.exit(fallas.length === 0 ? 0 : 1);
