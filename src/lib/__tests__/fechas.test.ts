import { describe, expect, it } from "vitest";
import { formatoFechaHora, formatoTicket } from "../fechas.js";

describe("fechas", () => {
  it("presenta en hora de Asunción (UTC-3)", () => {
    const fecha = new Date("2026-12-02T02:59:59.000Z");
    expect(formatoFechaHora(fecha)).toBe("2026-12-01 23:59:59");
    expect(formatoTicket(fecha)).toBe("01/12/2026 23:59");
  });
});
