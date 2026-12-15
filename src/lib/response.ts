import type { Response } from "express";

/**
 * Envelope de la API, el mismo que el back PHP anterior (el front lo tipa como `ApiEnvelope`):
 * `{ code, status, message, data }`. `status`: success, fail (4xx) o error (5xx).
 */
export type Envelope<T> = {
  code: number;
  status: "success" | "fail" | "error";
  message: string;
  data: T;
};

export function ok<T>(res: Response, data: T, message = "OK", code = 200) {
  const cuerpo: Envelope<T> = { code, status: "success", message, data };
  return res.status(code).json(cuerpo);
}

export function fallo(res: Response, code: number, message: string, details?: unknown) {
  const cuerpo: Envelope<null> & { details?: unknown } = {
    code,
    status: code >= 500 ? "error" : "fail",
    message,
    data: null,
    ...(details === undefined ? {} : { details }),
  };
  return res.status(code).json(cuerpo);
}
