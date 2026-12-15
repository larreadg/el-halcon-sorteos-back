import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../../../generated/prisma/client.js";
import { BadRequestError, NotFoundError } from "../../../errors/app-error.js";

vi.mock("../cupon.model.js", () => ({ crear: vi.fn(), buscarParaImpresion: vi.fn() }));
vi.mock("../../cliente/cliente.service.js", () => ({ verificarExiste: vi.fn() }));
vi.mock("../../parametro/parametro.service.js", () => ({ reglaCupones: vi.fn() }));

const cuponModel = await import("../cupon.model.js");
const clienteService = await import("../../cliente/cliente.service.js");
const parametroService = await import("../../parametro/parametro.service.js");
const { calcularCantidadCupones, generar } = await import("../cupon.service.js");

const regla = { montoPorRegla: new Prisma.Decimal(5000), cuponesPorRegla: 1 };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(parametroService.reglaCupones).mockResolvedValue(regla);
});

describe("calcularCantidadCupones", () => {
  it.each([
    [5000, 1, 1],
    [9999, 1, 1],
    [10000, 1, 2],
    [15000, 2, 6],
    [4999, 1, 0],
  ])("monto %i con %i cupón por regla → %i", (monto, cuponesPorRegla, esperado) => {
    expect(
      calcularCantidadCupones(new Prisma.Decimal(monto), { montoPorRegla: regla.montoPorRegla, cuponesPorRegla }),
    ).toBe(esperado);
  });
});

describe("generar", () => {
  it("rechaza con 400 un monto menor al de la regla", async () => {
    await expect(generar(1, 4999)).rejects.toThrowError(
      new BadRequestError("El monto mínimo de compra para generar cupones es Gs. 5.000"),
    );
    expect(cuponModel.crear).not.toHaveBeenCalled();
  });

  it("propaga el 404 del cliente inexistente", async () => {
    vi.mocked(clienteService.verificarExiste).mockRejectedValue(new NotFoundError("Cliente no encontrado"));
    await expect(generar(99, 10000)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("crea el cupón con la cantidad calculada", async () => {
    await generar(1, 27000);
    expect(cuponModel.crear).toHaveBeenCalledWith(1, new Prisma.Decimal(27000), 5);
  });
});
