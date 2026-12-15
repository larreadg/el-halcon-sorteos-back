import type { RequestHandler } from "express";
import { z } from "zod";
import { BadRequestError } from "../errors/app-error.js";

type RequestSchemas = {
  body?: z.ZodType;
  params?: z.ZodType;
  query?: z.ZodType;
};

/**
 * Valida body/params/query con Zod y reemplaza cada uno por su versión parseada. El mensaje es el
 * del primer problema, para que el front lo pueda mostrar tal cual.
 * En Express 5 req.query es un getter, por eso se redefine con defineProperty.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, _res, next) => {
    for (const key of ["body", "params", "query"] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key] ?? {});
      if (!result.success) {
        const mensaje = result.error.issues[0]?.message ?? "Datos de entrada inválidos";
        throw new BadRequestError(mensaje, z.flattenError(result.error));
      }
      Object.defineProperty(req, key, { value: result.data, writable: true, configurable: true });
    }
    next();
  };
}
