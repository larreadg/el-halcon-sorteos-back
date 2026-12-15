import { ConflictError, NotFoundError } from "../../errors/app-error.js";
import { esViolacionFk, esViolacionUnicidad } from "../../lib/errores-prisma.js";
import * as pcModel from "./pc.model.js";
import type { ActualizarPcInput, CrearPcInput } from "./pc.schema.js";

const NO_ENCONTRADA = "PC no encontrada";
const NOMBRE_DUPLICADO = "Ya existe una PC con ese nombre";
const CON_TURNOS = "La PC ya atendió turnos y no se puede eliminar: desactivala";

/** Pocas PCs (los puestos de atención): sin paginar. */
export function listar() {
  return pcModel.listar();
}

/** La PC si existe y está activa: 404 si no existe, 409 si está inactiva. Para el módulo turno. */
export async function obtenerActiva(id: number) {
  const pc = await pcModel.obtener(id);
  if (!pc) throw new NotFoundError(NO_ENCONTRADA);
  if (!pc.activa) throw new ConflictError("La PC está inactiva: no puede atender turnos");
  return pc;
}

export async function crear(datos: CrearPcInput) {
  if (await pcModel.buscarPorNombre(datos.nombre)) throw new ConflictError(NOMBRE_DUPLICADO);
  try {
    return await pcModel.crear(datos);
  } catch (err) {
    // Dos altas simultáneas con el mismo nombre: la segunda choca con el índice único.
    if (esViolacionUnicidad(err)) throw new ConflictError(NOMBRE_DUPLICADO);
    throw err;
  }
}

export async function actualizar(id: number, datos: ActualizarPcInput) {
  if (await pcModel.buscarPorNombre(datos.nombre, id)) throw new ConflictError(NOMBRE_DUPLICADO);
  try {
    const pc = await pcModel.actualizar(id, datos);
    if (!pc) throw new NotFoundError(NO_ENCONTRADA);
    return pc;
  } catch (err) {
    if (esViolacionUnicidad(err)) throw new ConflictError(NOMBRE_DUPLICADO);
    throw err;
  }
}

/**
 * Baja definitiva. Solo si la PC nunca tomó un turno: los turnos la referencian. Si ya tomó alguno,
 * se desactiva en su lugar.
 */
export async function eliminar(id: number): Promise<void> {
  if ((await pcModel.cantidadTurnos(id)) > 0) throw new ConflictError(CON_TURNOS);
  try {
    if (!(await pcModel.eliminar(id))) throw new NotFoundError(NO_ENCONTRADA);
  } catch (err) {
    // Tomó un turno entre la verificación y el borrado.
    if (esViolacionFk(err)) throw new ConflictError(CON_TURNOS);
    throw err;
  }
}
