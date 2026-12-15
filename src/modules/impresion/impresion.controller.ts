import type { RequestHandler } from "express";
import { ok } from "../../lib/response.js";
import * as impresionService from "./impresion.service.js";

export const imprimir: RequestHandler = async (req, res) => {
  const { id } = req.params as unknown as { id: number };
  ok(res, await impresionService.imprimirCupon(id), "Impresión enviada");
};
