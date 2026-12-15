import { describe, expect, it } from "vitest";
import { tamano } from "../impresion.escpos.js";
import { ticketTurno } from "../impresion.turno.js";

describe("ticketTurno", () => {
  it("imprime el comercio y el código grande, y corta avanzando lo justo", () => {
    const texto = ticketTurno("A12").toString("latin1");
    expect(texto.startsWith("\x1b@")).toBe(true);
    expect(texto).toContain("FERRETERIA EL HALCON\n");
    expect(texto).toContain(`${tamano(4, 4)}A12\n`);
    expect(texto.endsWith("\x1dVB\x00")).toBe(true);
    // Dos líneas de texto: nada más que consuma papel.
    expect(texto.split("\n")).toHaveLength(3);
  });

  it("tamano arma GS ! con ancho y alto", () => {
    expect(tamano(1, 1)).toBe("\x1d!\x00");
    expect(tamano(4, 4)).toBe("\x1d!\x33");
    expect(tamano(2, 3)).toBe("\x1d!\x12");
  });
});
