import type { RequestHandler } from "express";
import { ok } from "../../lib/response.js";
import * as healthService from "./health.service.js";

export const getHealth: RequestHandler = async (_req, res) => {
  ok(res, await healthService.estado());
};
