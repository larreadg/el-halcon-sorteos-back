import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundError, ServiceUnavailableError } from "../../../errors/app-error.js";

vi.mock("../cliente.model.js", () => ({
  buscarPorDocumento: vi.fn(),
  crearDesdeRegistro: vi.fn(),
  actualizar: vi.fn(),
  existe: vi.fn(),
}));
vi.mock("../../ws-personas/ws-personas.service.js", () => ({ buscarPorCedula: vi.fn() }));

const clienteModel = await import("../cliente.model.js");
const wsPersonas = await import("../../ws-personas/ws-personas.service.js");
const clienteService = await import("../cliente.service.js");

const cliente = {
  id: 1,
  nombres: "ANA",
  apellidos: "GOMEZ",
  documento: "7654321",
  telefono: null,
  ciudad: null,
  creadoEl: new Date(),
  modificadoEl: new Date(),
};

beforeEach(() => vi.resetAllMocks());

describe("obtenerPorDocumento", () => {
  it("devuelve el cliente local sin consultar el registro", async () => {
    vi.mocked(clienteModel.buscarPorDocumento).mockResolvedValue(cliente);
    await expect(clienteService.obtenerPorDocumento("7654321")).resolves.toBe(cliente);
    expect(wsPersonas.buscarPorCedula).not.toHaveBeenCalled();
  });

  it("da de alta al cliente con los nombres del registro", async () => {
    vi.mocked(clienteModel.buscarPorDocumento).mockResolvedValue(null);
    vi.mocked(wsPersonas.buscarPorCedula).mockResolvedValue({
      disponible: true,
      persona: { nombres: "ANA", apellidos: "GOMEZ" },
    });
    vi.mocked(clienteModel.crearDesdeRegistro).mockResolvedValue(cliente);
    await expect(clienteService.obtenerPorDocumento("7654321")).resolves.toBe(cliente);
    expect(clienteModel.crearDesdeRegistro).toHaveBeenCalledWith("7654321", "ANA", "GOMEZ");
  });

  it("404 si el registro no tiene la cédula", async () => {
    vi.mocked(clienteModel.buscarPorDocumento).mockResolvedValue(null);
    vi.mocked(wsPersonas.buscarPorCedula).mockResolvedValue({ disponible: true, persona: null });
    await expect(clienteService.obtenerPorDocumento("1")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("503 si el registro no está disponible", async () => {
    vi.mocked(clienteModel.buscarPorDocumento).mockResolvedValue(null);
    vi.mocked(wsPersonas.buscarPorCedula).mockResolvedValue({ disponible: false });
    await expect(clienteService.obtenerPorDocumento("1")).rejects.toBeInstanceOf(ServiceUnavailableError);
  });
});

describe("actualizar", () => {
  it("404 si no existe", async () => {
    vi.mocked(clienteModel.actualizar).mockResolvedValue(null);
    await expect(
      clienteService.actualizar(9, { nombres: "A", apellidos: "B", telefono: null, ciudad: null }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
