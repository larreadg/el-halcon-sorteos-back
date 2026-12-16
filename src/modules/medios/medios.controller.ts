import type { RequestHandler } from "express";
import { ok } from "../../lib/response.js";
import * as mediosService from "./medios.service.js";

export const promociones: RequestHandler = async (_req, res) => {
  ok(res, await mediosService.promociones());
};
