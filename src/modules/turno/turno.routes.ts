import { Router } from "express";
import { validate } from "../../middlewares/validate.js";
import { atencion, llamarSiguiente, sacarTurno } from "./turno.controller.js";
import { atencionQuerySchema, llamarSiguienteSchema } from "./turno.schema.js";

export const turnoRouter = Router();

turnoRouter.post("/", sacarTurno);
turnoRouter.post("/siguiente", validate({ body: llamarSiguienteSchema }), llamarSiguiente);
turnoRouter.get("/atencion", validate({ query: atencionQuerySchema }), atencion);
