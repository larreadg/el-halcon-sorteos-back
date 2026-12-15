import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../../../generated/prisma/client.js";
import { ConflictError, NotFoundError } from "../../../errors/app-error.js";
import { crearPcSchema } from "../pc.schema.js";

vi.mock("../pc.model.js", () => ({
  obtener: vi.fn(),
  listar: vi.fn(),
  buscarPorNombre: vi.fn(),
  crear: vi.fn(),
  actualizar: vi.fn(),
  cantidadTurnos: vi.fn(),
  eliminar: vi.fn(),
}));

const pcModel = await import("../pc.model.js");
const pcService = await import("../pc.service.js");

const pc = { id: 1, nombre: "CAJA 1", activa: true, creadoEl: new Date(), modificadoEl: new Date() };

function errorPrisma(code: string) {
  return new Prisma.PrismaClientKnownRequestError("error", { code, clientVersion: "7" });
}

beforeEach(() => vi.resetAllMocks());

describe("schema", () => {
  it("normaliza el nombre y activa por defecto", () => {
    expect(crearPcSchema.parse({ nombre: "  caja 1 " })).toEqual({ nombre: "CAJA 1", activa: true });
  });

  it("rechaza el nombre vacío", () => {
    expect(crearPcSchema.safeParse({ nombre: "   " }).success).toBe(false);
  });
});

describe("crear", () => {
  it("crea la PC", async () => {
    vi.mocked(pcModel.buscarPorNombre).mockResolvedValue(null);
    vi.mocked(pcModel.crear).mockResolvedValue(pc);
    await expect(pcService.crear({ nombre: "CAJA 1", activa: true })).resolves.toBe(pc);
  });

  it("409 si el nombre ya existe", async () => {
    vi.mocked(pcModel.buscarPorNombre).mockResolvedValue({ id: 2 });
    await expect(pcService.crear({ nombre: "CAJA 1", activa: true })).rejects.toBeInstanceOf(ConflictError);
    expect(pcModel.crear).not.toHaveBeenCalled();
  });

  it("409 si un alta simultánea gana la carrera", async () => {
    vi.mocked(pcModel.buscarPorNombre).mockResolvedValue(null);
    vi.mocked(pcModel.crear).mockRejectedValue(errorPrisma("P2002"));
    await expect(pcService.crear({ nombre: "CAJA 1", activa: true })).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("actualizar", () => {
  it("valida el nombre contra las demás PCs", async () => {
    vi.mocked(pcModel.buscarPorNombre).mockResolvedValue(null);
    vi.mocked(pcModel.actualizar).mockResolvedValue(pc);
    await pcService.actualizar(1, { nombre: "CAJA 1", activa: false });
    expect(pcModel.buscarPorNombre).toHaveBeenCalledWith("CAJA 1", 1);
  });

  it("404 si no existe", async () => {
    vi.mocked(pcModel.buscarPorNombre).mockResolvedValue(null);
    vi.mocked(pcModel.actualizar).mockResolvedValue(null);
    await expect(pcService.actualizar(9, { nombre: "X", activa: true })).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("eliminar", () => {
  it("borra la PC sin turnos", async () => {
    vi.mocked(pcModel.cantidadTurnos).mockResolvedValue(0);
    vi.mocked(pcModel.eliminar).mockResolvedValue(true);
    await expect(pcService.eliminar(1)).resolves.toBeUndefined();
  });

  it("409 si ya atendió turnos", async () => {
    vi.mocked(pcModel.cantidadTurnos).mockResolvedValue(3);
    await expect(pcService.eliminar(1)).rejects.toBeInstanceOf(ConflictError);
    expect(pcModel.eliminar).not.toHaveBeenCalled();
  });

  it("404 si no existe", async () => {
    vi.mocked(pcModel.cantidadTurnos).mockResolvedValue(0);
    vi.mocked(pcModel.eliminar).mockResolvedValue(false);
    await expect(pcService.eliminar(9)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("409 si tomó un turno justo antes del borrado", async () => {
    vi.mocked(pcModel.cantidadTurnos).mockResolvedValue(0);
    vi.mocked(pcModel.eliminar).mockRejectedValue(errorPrisma("P2003"));
    await expect(pcService.eliminar(1)).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("obtenerActiva", () => {
  it("devuelve la PC activa", async () => {
    vi.mocked(pcModel.obtener).mockResolvedValue(pc);
    await expect(pcService.obtenerActiva(1)).resolves.toBe(pc);
  });

  it("404 si no existe", async () => {
    vi.mocked(pcModel.obtener).mockResolvedValue(null);
    await expect(pcService.obtenerActiva(9)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("409 si está inactiva", async () => {
    vi.mocked(pcModel.obtener).mockResolvedValue({ ...pc, activa: false });
    await expect(pcService.obtenerActiva(1)).rejects.toBeInstanceOf(ConflictError);
  });
});
