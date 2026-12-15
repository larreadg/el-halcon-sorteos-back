import { Prisma } from "../../generated/prisma/client.js";
import { BadRequestError, NotFoundError } from "../../errors/app-error.js";
import { formatoGuaranies } from "../../lib/montos.js";
import * as clienteService from "../cliente/cliente.service.js";
import * as parametroService from "../parametro/parametro.service.js";
import type { ReglaCupones } from "../parametro/parametro.service.js";
import * as cuponModel from "./cupon.model.js";

/** Cupones que da una compra: una regla cumplida por cada `montoPorRegla` completo. */
export function calcularCantidadCupones(montoCompra: Prisma.Decimal, regla: ReglaCupones): number {
  const reglasCumplidas = montoCompra.div(regla.montoPorRegla).floor().toNumber();
  return reglasCumplidas * regla.cuponesPorRegla;
}

export async function generar(clienteId: number, montoCompraGs: number) {
  await clienteService.verificarExiste(clienteId);

  const montoCompra = new Prisma.Decimal(montoCompraGs);
  const regla = await parametroService.reglaCupones();

  if (montoCompra.lt(regla.montoPorRegla)) {
    throw new BadRequestError(
      `El monto mínimo de compra para generar cupones es ${formatoGuaranies(regla.montoPorRegla)}`,
    );
  }

  const cantidad = calcularCantidadCupones(montoCompra, regla);
  return cuponModel.crear(clienteId, montoCompra, cantidad);
}

export async function obtenerParaImpresion(id: number) {
  const cupon = await cuponModel.buscarParaImpresion(id);
  if (!cupon) throw new NotFoundError("Cupón no encontrado");
  return cupon;
}
