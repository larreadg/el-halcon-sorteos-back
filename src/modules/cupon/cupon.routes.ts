import { Router } from "express";
import { validate } from "../../middlewares/validate.js";
import { generar } from "./cupon.controller.js";
import { clienteIdParamsSchema, generarCuponesSchema } from "./cupon.schema.js";

/** Montado en /clientes/:id/cupones (los cupones de una compra del cliente). */
export const cuponesDeClienteRouter = Router({ mergeParams: true });

cuponesDeClienteRouter.post("/", validate({ params: clienteIdParamsSchema, body: generarCuponesSchema }), generar);
