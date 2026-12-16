import type { Request, Response } from "express";

/** Cada cuánto se manda un latido a los clientes: mantiene viva la conexión (Cloudflare corta a los
 * 100 s sin datos) y le dice a la pantalla que sigue conectada aunque no haya turnos nuevos. */
export const LATIDO_SSE_MS = 20_000;

/**
 * Canal de Server-Sent Events: cada cliente (una pantalla) recibe los datos al instante con
 * `enviar`, como `data: <json>`, y un `event: latido` cada LATIDO_SSE_MS.
 */
export class CanalSse<T> {
  private readonly clientes = new Set<Response>();
  private latido?: ReturnType<typeof setInterval>;

  constructor(private readonly latidoMs = LATIDO_SSE_MS) {}

  get cantidad(): number {
    return this.clientes.size;
  }

  /** Abre el stream de `res` y, si se da, le manda ya el estado actual. */
  agregar(req: Request, res: Response, inicial?: T): void {
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    // no-transform: que ningún proxy lo comprima ni lo junte; X-Accel-Buffering: nginx no lo retiene.
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();
    // Si se corta, el navegador reintenta a los 3 s.
    res.write("retry: 3000\n\n");
    if (inicial !== undefined) res.write(mensaje(inicial));
    this.clientes.add(res);
    this.iniciarLatido();
    req.on("close", () => {
      this.clientes.delete(res);
      if (!this.clientes.size) this.detenerLatido();
    });
  }

  enviar(datos: T): void {
    const texto = mensaje(datos);
    for (const res of this.clientes) res.write(texto);
  }

  /** Cierra todos los streams (al apagar el servidor). */
  cerrar(): void {
    this.detenerLatido();
    for (const res of this.clientes) res.end();
    this.clientes.clear();
  }

  private iniciarLatido(): void {
    if (this.latido) return;
    this.latido = setInterval(() => {
      for (const res of this.clientes) res.write("event: latido\ndata: {}\n\n");
    }, this.latidoMs);
    this.latido.unref();
  }

  private detenerLatido(): void {
    clearInterval(this.latido);
    this.latido = undefined;
  }
}

function mensaje(datos: unknown): string {
  return `data: ${JSON.stringify(datos)}\n\n`;
}
