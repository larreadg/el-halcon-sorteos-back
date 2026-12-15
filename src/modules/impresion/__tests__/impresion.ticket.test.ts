import { describe, expect, it } from "vitest";
import { Prisma } from "../../../generated/prisma/client.js";
import type { CuponParaImpresion } from "../../cupon/cupon.model.js";
import { ANCHO, ascii, serie, ticket, tickets } from "../impresion.ticket.js";

const cupon: CuponParaImpresion = {
  id: 42,
  clienteId: 1,
  montoCompra: new Prisma.Decimal(1_250_000),
  cantidadCupon: 3,
  creadoEl: new Date("2026-11-30T13:20:00.000Z"),
  cliente: {
    nombres: "José María",
    apellidos: "Peña Ñandutí",
    documento: "1234567",
    ciudad: "Encarnación",
    telefono: "0981123456",
  },
};

describe("impresion.ticket", () => {
  it("ascii quita tildes y la Ñ", () => {
    expect(ascii("ÑANDUTÍ Güemes")).toBe("NANDUTI Guemes");
  });

  it("serie con 8 dígitos y número de ticket", () => {
    expect(serie(42, 3)).toBe("00000042-3");
  });

  it("arma el ticket con los datos del cliente y del cupón", () => {
    const t = ticket(cupon, 2);
    expect(t.startsWith("\x1b@")).toBe(true);
    expect(t.endsWith("\x1dV\x00")).toBe(true);
    expect(t).toContain("JOSE MARIA PENA NANDUTI\n");
    expect(t).toContain("CI: 1234567\n");
    expect(t).toContain("ENCARNACION\n");
    expect(t).toContain("30/11/2026 10:20 Gs. 1.250.000\n");
    expect(t).toContain("CUPON 2 DE 3\n");
    expect(t).toContain("SERIE: 00000042-2\n");
  });

  it("recorta las líneas al ancho del papel", () => {
    const largo = { ...cupon, cliente: { ...cupon.cliente, nombres: "A".repeat(80) } };
    const comandos = ["\x1b@", "\x1ba\x00", "\x1ba\x01", "\x1dV\x00"];
    const texto = comandos.reduce((t, c) => t.replaceAll(c, ""), ticket(largo, 1));
    expect(texto.split("\n").every((l) => l.length <= ANCHO)).toBe(true);
  });

  it("une los tickets pedidos en un buffer de un byte por carácter", () => {
    const buffer = tickets(cupon, 3);
    const texto = buffer.toString("latin1");
    expect(texto.match(/CUPON \d DE 3/g)).toEqual(["CUPON 1 DE 3", "CUPON 2 DE 3", "CUPON 3 DE 3"]);
    expect(buffer.length).toBe(texto.length);
  });
});
