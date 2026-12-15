import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../health.model.js", () => ({ baseResponde: vi.fn().mockResolvedValue(true) }));

const { app } = await import("../../../app.js");

let server: Server;
let baseUrl: string;

beforeAll(() => {
  server = app.listen(0);
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
});

describe("HTTP", () => {
  it("GET /health responde con el envelope del front", async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      code: 200,
      status: "success",
      message: "OK",
      data: { status: "ok", database: "ok" },
    });
  });

  it("monto inválido → 400 fail, sin tocar la base", async () => {
    const res = await fetch(`${baseUrl}/clientes/1/cupones`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monto_compra: 0 }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      code: 400,
      status: "fail",
      message: "El monto de compra debe ser mayor a cero",
      data: null,
    });
  });

  it("PUT /clientes/:id sin nombres → 400", async () => {
    const res = await fetch(`${baseUrl}/clientes/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apellidos: "X" }),
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { message: string }).message).toBe("Nombres y apellidos son requeridos");
  });

  it("ruta inexistente → 404", async () => {
    const res = await fetch(`${baseUrl}/nada`);
    expect(res.status).toBe(404);
  });
});
