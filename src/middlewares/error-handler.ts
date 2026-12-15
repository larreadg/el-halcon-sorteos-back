import type { ErrorRequestHandler, RequestHandler } from "express";
import { isProduction } from "../config/env.js";
import { AppError, BadRequestError, NotFoundError } from "../errors/app-error.js";
import { logger } from "../lib/logger.js";
import { fallo } from "../lib/response.js";

export const notFoundHandler: RequestHandler = () => {
  throw new NotFoundError("Ruta no encontrada");
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  // JSON mal formado (lo lanza express.json)
  const appError = err instanceof SyntaxError && "body" in err ? new BadRequestError("JSON inválido") : err;

  if (appError instanceof AppError) {
    fallo(res, appError.statusCode, appError.message, appError.details);
    return;
  }

  logger.error({ err, method: req.method, url: req.originalUrl }, "Error no controlado");
  fallo(res, 500, isProduction ? "Error interno del servidor" : String(err?.message ?? err));
};
