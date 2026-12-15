import { NotFoundError, ServiceUnavailableError } from "../../errors/app-error.js";
import * as wsPersonasService from "../ws-personas/ws-personas.service.js";
import * as clienteModel from "./cliente.model.js";
import type { ActualizarClienteInput } from "./cliente.schema.js";

const NO_ENCONTRADO = "Cliente no encontrado";

/**
 * Cliente por documento. Si todavía no está en la base, lo busca en el registro de personas y lo da
 * de alta con sus nombres y apellidos.
 */
export async function obtenerPorDocumento(documento: string) {
  const local = await clienteModel.buscarPorDocumento(documento);
  if (local) return local;

  const consulta = await wsPersonasService.buscarPorCedula(documento);
  if (!consulta.disponible) {
    throw new ServiceUnavailableError("El registro de personas no está disponible. Intente nuevamente.");
  }
  if (!consulta.persona) throw new NotFoundError(NO_ENCONTRADO);

  return clienteModel.crearDesdeRegistro(documento, consulta.persona.nombres, consulta.persona.apellidos);
}

export async function actualizar(id: number, datos: ActualizarClienteInput) {
  const cliente = await clienteModel.actualizar(id, datos);
  if (!cliente) throw new NotFoundError(NO_ENCONTRADO);
  return cliente;
}

/** Lanza 404 si el cliente no existe. Para los módulos que operan sobre un cliente. */
export async function verificarExiste(id: number): Promise<void> {
  if (!(await clienteModel.existe(id))) throw new NotFoundError(NO_ENCONTRADO);
}
