import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../../../generated/prisma/client.js";
import { ConflictError, NotFoundError } from "../../../errors/app-error.js";

vi.mock("../turno.model.js", () => ({
  siguienteNumero: vi.fn(),
  crear: vi.fn(),
  tomarSiguiente: vi.fn(),
  contarPendientes: vi.fn(),
  ultimoDePc: vi.fn(),
  reanunciar: vi.fn(),
  anunciadosDelDia: vi.fn(),
  enTransaccion: vi.fn((fn: (tx: unknown) => Promise<unknown>) => fn({})),
}));
vi.mock("../../impresion/impresion.service.js", () => ({ imprimirTurno: vi.fn() }));
vi.mock("../../pc/pc.service.js", () => ({ obtenerActiva: vi.fn() }));

const turnoModel = await import("../turno.model.js");
const impresionService = await import("../../impresion/impresion.service.js");
const pcService = await import("../../pc/pc.service.js");
const { sacarTurno, codigoTurno, llamarSiguiente, atencion, llamarNuevamente, pantalla } = await import("../turno.service.js");

const pc = { id: 3, nombre: "CAJA 1", activa: true, creadoEl: new Date(), modificadoEl: new Date() };
const atendido = {
  id: 10,
  fecha: new Date("2026-12-14T00:00:00.000Z"),
  numero: 4,
  atendidoEl: new Date(),
  anunciadoEl: new Date(),
  pc: { id: 3, nombre: "CAJA 1" },
};

beforeEach(() => {
  vi.mocked(turnoModel.siguienteNumero).mockReset().mockResolvedValue(7);
  vi.mocked(turnoModel.crear)
    .mockReset()
    .mockImplementation(async (_tx, fecha, numero) => ({ id: 1, fecha, numero, creadoEl: new Date() }));
  vi.mocked(impresionService.imprimirTurno).mockReset().mockResolvedValue();
  vi.mocked(turnoModel.tomarSiguiente).mockReset().mockResolvedValue(atendido);
  vi.mocked(turnoModel.contarPendientes).mockReset().mockResolvedValue(2);
  vi.mocked(turnoModel.ultimoDePc).mockReset().mockResolvedValue(null);
  vi.mocked(pcService.obtenerActiva).mockReset().mockResolvedValue(pc);
});

describe("turno.service", () => {
  it("código con la letra y el número", () => {
    expect(codigoTurno(1)).toBe("A1");
    expect(codigoTurno(123)).toBe("A123");
  });

  it("usa el día de Asunción, no el UTC", async () => {
    // 02:30 UTC del 15 = 23:30 del 14 en Asunción.
    await sacarTurno(new Date("2026-12-15T02:30:00.000Z"));
    expect(turnoModel.siguienteNumero).toHaveBeenCalledWith({}, "2026-12-14");
    expect(turnoModel.crear).toHaveBeenCalledWith({}, new Date("2026-12-14T00:00:00.000Z"), 7);
  });

  it("imprime el turno entregado", async () => {
    const r = await sacarTurno();
    expect(r.codigo).toBe("A7");
    expect(r.impreso).toBe(true);
    expect(impresionService.imprimirTurno).toHaveBeenCalledWith("A7");
  });

  it("si la impresora falla, el turno igual se entrega", async () => {
    vi.mocked(impresionService.imprimirTurno).mockRejectedValue(new Error("spawn lp ENOENT"));
    const r = await sacarTurno();
    expect(r).toMatchObject({ codigo: "A7", impreso: false });
  });
});

describe("llamarSiguiente", () => {
  it("toma el siguiente pendiente del día de Asunción para la PC", async () => {
    const ahora = new Date("2026-12-15T02:30:00.000Z"); // 23:30 del 14 en Asunción
    const r = await llamarSiguiente(3, ahora);
    expect(turnoModel.tomarSiguiente).toHaveBeenCalledWith({}, "2026-12-14", 3, ahora);
    expect(turnoModel.contarPendientes).toHaveBeenCalledWith(new Date("2026-12-14T00:00:00.000Z"));
    expect(r).toEqual({ turno: atendido, pendientes: 2 });
  });

  it("sin pendientes devuelve turno null", async () => {
    vi.mocked(turnoModel.tomarSiguiente).mockResolvedValue(null);
    vi.mocked(turnoModel.contarPendientes).mockResolvedValue(0);
    await expect(llamarSiguiente(3)).resolves.toEqual({ turno: null, pendientes: 0 });
  });

  it("una PC inactiva no llama turnos", async () => {
    vi.mocked(pcService.obtenerActiva).mockRejectedValue(new ConflictError("inactiva"));
    await expect(llamarSiguiente(3)).rejects.toBeInstanceOf(ConflictError);
    expect(turnoModel.tomarSiguiente).not.toHaveBeenCalled();
  });

  it("reintenta ante un deadlock", async () => {
    vi.mocked(turnoModel.tomarSiguiente)
      .mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("deadlock", { code: "P2034", clientVersion: "7" }))
      .mockResolvedValueOnce(atendido);
    await expect(llamarSiguiente(3)).resolves.toMatchObject({ turno: atendido });
    expect(turnoModel.tomarSiguiente).toHaveBeenCalledTimes(2);
  });
});

describe("llamarSiguiente con la PC borrada a mitad del llamado", () => {
  it("responde PC no encontrada (404), no un error interno", async () => {
    vi.mocked(turnoModel.tomarSiguiente).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("FK", { code: "P2003", clientVersion: "7" }),
    );
    await expect(llamarSiguiente(3)).rejects.toBeInstanceOf(NotFoundError);
    expect(turnoModel.contarPendientes).not.toHaveBeenCalled();
  });
});

describe("atencion", () => {
  it("último turno de la PC y pendientes del día", async () => {
    vi.mocked(turnoModel.ultimoDePc).mockResolvedValue(atendido);
    await expect(atencion(3)).resolves.toEqual({ actual: atendido, pendientes: 2 });
  });
});

describe("llamarNuevamente", () => {
  it("vuelve a anunciar el último turno de la PC en el día, sin tomar otro", async () => {
    const ahora = new Date("2026-12-15T15:00:00.000Z");
    vi.mocked(turnoModel.ultimoDePc).mockResolvedValue(atendido);
    vi.mocked(turnoModel.reanunciar).mockResolvedValue({ ...atendido, anunciadoEl: ahora });
    const r = await llamarNuevamente(3, ahora);
    expect(turnoModel.ultimoDePc).toHaveBeenCalledWith(new Date("2026-12-15T00:00:00.000Z"), 3);
    expect(turnoModel.reanunciar).toHaveBeenCalledWith(10, ahora);
    expect(turnoModel.tomarSiguiente).not.toHaveBeenCalled();
    expect(r.turno?.anunciadoEl).toEqual(ahora);
  });

  it("sin turnos llamados hoy por la PC, turno null", async () => {
    vi.mocked(turnoModel.ultimoDePc).mockResolvedValue(null);
    await expect(llamarNuevamente(3)).resolves.toEqual({ turno: null });
    expect(turnoModel.reanunciar).not.toHaveBeenCalled();
  });

  it("PC inactiva: 409, no anuncia", async () => {
    vi.mocked(pcService.obtenerActiva).mockRejectedValue(new ConflictError("inactiva"));
    await expect(llamarNuevamente(3)).rejects.toBeInstanceOf(ConflictError);
    expect(turnoModel.reanunciar).not.toHaveBeenCalled();
  });
});

describe("pantalla", () => {
  it("los últimos anunciados del día de Asunción", async () => {
    vi.mocked(turnoModel.anunciadosDelDia).mockReset().mockResolvedValue([atendido]);
    await expect(pantalla(new Date("2026-12-15T02:30:00.000Z"))).resolves.toEqual([atendido]);
    expect(turnoModel.anunciadosDelDia).toHaveBeenCalledWith(new Date("2026-12-14T00:00:00.000Z"), 8);
  });
});
