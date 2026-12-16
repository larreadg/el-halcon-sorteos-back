import { Router } from "express";
import { validate } from "../../middlewares/validate.js";
import {
  atencion,
  llamarNuevamente,
  llamarSiguiente,
  pantalla,
  pantallaEventos,
  sacarTurno,
} from "./turno.controller.js";
import { atencionQuerySchema, llamarSiguienteSchema } from "./turno.schema.js";

export const turnoRouter = Router();

turnoRouter.post("/", sacarTurno);
turnoRouter.post("/siguiente", validate({ body: llamarSiguienteSchema }), llamarSiguiente);
turnoRouter.post("/nuevamente", validate({ body: llamarSiguienteSchema }), llamarNuevamente);
turnoRouter.get("/atencion", validate({ query: atencionQuerySchema }), atencion);
turnoRouter.get("/pantalla", pantalla);
turnoRouter.get("/pantalla/eventos", pantallaEventos);
