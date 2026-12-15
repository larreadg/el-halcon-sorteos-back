import { Router } from "express";
import { validate } from "../../middlewares/validate.js";
import { actualizar, obtenerPorDocumento } from "./cliente.controller.js";
import { actualizarClienteSchema, documentoParamsSchema, idParamsSchema } from "./cliente.schema.js";

export const clienteRouter = Router();

clienteRouter.get("/documento/:documento", validate({ params: documentoParamsSchema }), obtenerPorDocumento);
clienteRouter.put("/:id", validate({ params: idParamsSchema, body: actualizarClienteSchema }), actualizar);
