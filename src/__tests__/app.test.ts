import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Front compilado de mentira, para probar que el back lo sirve junto con la API (producción).
const dist = mkdtempSync(join(tmpdir(), "front-"));
writeFileSync(join(dist, "index.html"), "<!doctype html><title>El Halcon</title>");
writeFileSync(join(dist, "main-ABC123.js"), "console.log(1)");
process.env.FRONT_DIST = dist;

vi.mock("../modules/health/health.model.js", () => ({ baseResponde: vi.fn().mockResolvedValue(true) }));

const { app } = await import("../app.js");

let server: Server;
let base: string;

beforeAll(() => {
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
  rmSync(dist, { recursive: true, force: true });
  delete process.env.FRONT_DIST;
});

describe("producción: front y API en el mismo proceso", () => {
  it("sirve index.html en / sin caché", async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("El Halcon");
    expect(res.headers.get("cache-control")).toBe("no-cache");
  });

  it("los archivos con hash se cachean", async () => {
    const res = await fetch(`${base}/main-ABC123.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");
  });

  it("la API responde en /api (como la llama el front) y sin prefijo (proxy de desarrollo)", async () => {
    for (const ruta of ["/api/health", "/health"]) {
      const res = await fetch(base + ruta);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ status: "success" });
    }
  });

  it("una ruta desconocida de la API sigue dando 404 con el envelope", async () => {
    const res = await fetch(`${base}/api/no-existe`);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 404, status: "fail" });
  });
});
