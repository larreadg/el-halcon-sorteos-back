export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/**
 * Request mal formado o datos inválidos. 400 y no 422: el front muestra el aviso de monto mínimo
 * ante un 400 al generar cupones.
 */
export class BadRequestError extends AppError {
  constructor(message = "Solicitud mal formada", details?: unknown) {
    super(400, message, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Recurso no encontrado") {
    super(404, message);
  }
}

/** La operación choca con el estado actual del recurso (duplicado, en uso). */
export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, message);
  }
}

/** Un servicio externo del que depende la operación no responde o no está disponible. */
export class ServiceUnavailableError extends AppError {
  constructor(message: string) {
    super(503, message);
  }
}
