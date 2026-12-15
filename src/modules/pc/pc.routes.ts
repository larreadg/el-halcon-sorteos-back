import { Router } from "express";
import { validate } from "../../middlewares/validate.js";
import { actualizarPc, crearPc, eliminarPc, listarPcs } from "./pc.controller.js";
import { actualizarPcSchema, crearPcSchema, idParamsSchema } from "./pc.schema.js";

export const pcRouter = Router();

pcRouter.get("/", listarPcs);
pcRouter.post("/", validate({ body: crearPcSchema }), crearPc);
pcRouter.put("/:id", validate({ params: idParamsSchema, body: actualizarPcSchema }), actualizarPc);
pcRouter.delete("/:id", validate({ params: idParamsSchema }), eliminarPc);
