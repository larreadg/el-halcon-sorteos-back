import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearRelay, type EstadoRelay } from "../relay.js";

const CLAVE = "x".repeat(40);
const dir = mkdtempSync(join(tmpdir(), "relay-"));
for (const d of ["audios/tickets", "audios/efectos", "promos", "front"]) mkdirSync(join(dir, d), { recursive: true });
writeFileSync(join(dir, "audios", "tickets", "t_1.mp3"), "mp3");
writeFileSync(join(dir, "audios", "efectos", "timbre.mp3"), "mp3");
writeFileSync(join(dir, "promos", "2.jpg"), "jpg");
writeFileSync(join(dir, "promos", "notas.txt"), "no");
writeFileSync(join(dir, "front", "index.html"), "<html>pantalla</html>");

const relay = crearRelay({
  clave: CLAVE,
  audiosDir: join(dir, "audios"),
  promocionesDir: join(dir, "promos"),
  frontDist: join(dir, "front"),
  latidoMs: 50,
});
let server: Server;
let base: string;

beforeAll(async () => {
  server = createServer(relay.app);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  relay.cerrar();
  await new Promise((r) => server.close(r));
  rmSync(dir, { recursive: true, force: true });
});

function estado(ahora: number, codigos: number[]): EstadoRelay {
  return {
    ahora,
    turnos: codigos.map((n) => ({ id: n, codigo: `A${n}`, numero: n, pc_nombre: "MOSTRADOR 1", anuncio: ahora - n })),
  };
}

function publicar(e: unknown, clave = CLAVE) {
  return fetch(`${base}/api/estado`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${clave}` },
    body: JSON.stringify(e),
  });
}

/** Lee del stream SSE hasta juntar `n` eventos (data o latido). */
async function leerEventos(n: number, alAbrir?: () => Promise<unknown>): Promise<string[]> {
  const ctrl = new AbortController();
  const r = await fetch(`${base}/api/turnos/pantalla/eventos`, { signal: ctrl.signal });
  expect(r.headers.get("content-type")).toContain("text/event-stream");
  const lector = r.body!.getReader();
  const dec = new TextDecoder();
  let texto = "";
  let abierto = false;
  for (;;) {
    const { value } = await lector.read();
    texto += dec.decode(value);
    const eventos = texto.split("\n\n").filter((b) => b && !b.startsWith("retry:"));
    if (!abierto && alAbrir) {
      abierto = true;
      await alAbrir();
    }
    if (eventos.length >= n) {
      ctrl.abort();
      return eventos.slice(0, n);
    }
  }
}

describe("relay de la pantalla", () => {
  it("recién arrancado, sin datos del local, no manda estado al conectarse (solo latidos)", async () => {
    expect(await leerEventos(1)).toEqual(["event: latido\ndata: {}"]);
  });

  it("rechaza publicar sin la clave", async () => {
    expect((await publicar(estado(1000, [1]), "otra-clave")).status).toBe(401);
    expect((await fetch(`${base}/api/estado`, { method: "PUT" })).status).toBe(401);
  });

  it("valida el estado", async () => {
    expect((await publicar({ turnos: "no" })).status).toBe(400);
  });

  it("guarda el último estado e ignora uno viejo que llega tarde", async () => {
    expect((await publicar(estado(10_000, [2, 1]))).status).toBe(204);
    expect((await publicar(estado(9_000, [1]))).status).toBe(204);
    const r = (await (await fetch(`${base}/api/turnos/pantalla`)).json()) as { data: EstadoRelay };
    expect(r.data.turnos.map((t: { codigo: string }) => t.codigo)).toEqual(["A2", "A1"]);
  });

  it("manda el estado al conectarse y cada cambio al instante, con latidos", async () => {
    const eventos = await leerEventos(3, () => publicar(estado(20_000, [3, 2, 1])));
    const datos = eventos.filter((e) => e.startsWith("data:")).map((e) => JSON.parse(e.slice(5)));
    expect(datos[0].turnos.map((t: { codigo: string }) => t.codigo)).toEqual(["A2", "A1"]);
    expect(datos[1].turnos.map((t: { codigo: string }) => t.codigo)).toEqual(["A3", "A2", "A1"]);
    const masLatidos = await leerEventos(2);
    expect(masLatidos[1]).toBe("event: latido\ndata: {}");
  });

  it("sirve audios, promociones y la pantalla", async () => {
    expect((await fetch(`${base}/api/medios/audios/tickets/t_1.mp3`)).status).toBe(200);
    expect((await fetch(`${base}/api/medios/audios/tickets/t_9.mp3`)).status).toBe(404);
    expect((await fetch(`${base}/api/medios/audios/efectos/timbre.mp3`)).status).toBe(200);
    const promos = (await (await fetch(`${base}/api/medios/promociones`)).json()) as { data: unknown };
    expect(promos.data).toEqual([{ archivo: "2.jpg", tipo: "imagen" }]);
    expect((await fetch(`${base}/api/medios/promociones/2.jpg`)).status).toBe(200);
    const raiz = await fetch(`${base}/`, { redirect: "manual" });
    expect(raiz.headers.get("location")).toBe("/pantalla#/pantalla");
    expect(await (await fetch(`${base}/pantalla`)).text()).toContain("pantalla");
    expect((await fetch(`${base}/api/otra`)).status).toBe(404);
  });
});
