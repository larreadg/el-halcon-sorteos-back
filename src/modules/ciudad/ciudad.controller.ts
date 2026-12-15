import type { RequestHandler } from "express";
import { ok } from "../../lib/response.js";
import * as ciudadService from "./ciudad.service.js";

export const listarCiudades: RequestHandler = async (_req, res) => {
  ok(res, await ciudadService.listar());
};
