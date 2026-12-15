import { Router } from "express";
import { validate } from "../../middlewares/validate.js";
import { imprimir } from "./impresion.controller.js";
import { cuponIdParamsSchema } from "./impresion.schema.js";

/** Montado en /cupones/:id/imprimir. */
export const impresionRouter = Router({ mergeParams: true });

impresionRouter.post("/", validate({ params: cuponIdParamsSchema }), imprimir);
