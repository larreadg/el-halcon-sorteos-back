import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { CanalSse } from "../../lib/sse.js";
import * as turnoService from "./turno.service.js";
import type { EstadoPantalla } from "./turno.service.js";

/**
 * Pantalla de turnos en vivo. Cada llamado (o "llamar nuevamente") llega al instante:
 * - a las pantallas del local, por el canal SSE GET /turnos/pantalla/eventos;
 * - al relay público (RELAY_URL, ver src/relay), que lo reenvía a las TV por internet.
 * Además, cada REPUBLICAR_MS se vuelve a calcular y publicar: así el relay se pone al día solo si se
 * reinició o se cortó internet, y las pantallas ven el cambio de día. Si el relay no responde, el
 * local sigue igual: solo se registra en el log.
 */
export const REPUBLICAR_MS = 30_000;
const TIMEOUT_RELAY_MS = 5_000;

const canal = new CanalSse<EstadoPantalla>();
let enviado = "";
let relayCaido = false;
let republicar: ReturnType<typeof setInterval> | undefined;
/** Las publicaciones al relay van de a una y en orden: nunca llega un estado viejo después de uno nuevo. */
let cola: Promise<void> = Promise.resolve();

export async function suscribirPantalla(req: Request, res: Response): Promise<void> {
  canal.agregar(req, res, await turnoService.estadoPantalla());
}

/** Hubo un llamado: el estado nuevo va a las pantallas y al relay. No espera ni falla. */
export function avisarCambioPantalla(): void {
  void actualizar(true);
}

export function iniciarPantalla(): void {
  if (republicar) return;
  republicar = setInterval(() => void actualizar(false), REPUBLICAR_MS);
  republicar.unref();
  void actualizar(false);
}

export function detenerPantalla(): void {
  clearInterval(republicar);
  republicar = undefined;
  canal.cerrar();
}

async function actualizar(forzar: boolean): Promise<void> {
  let estado: EstadoPantalla;
  try {
    estado = await turnoService.estadoPantalla();
  } catch (err) {
    logger.error({ err }, "No se pudo armar el estado de la pantalla");
    return;
  }
  // Las pantallas locales: solo si cambió algo (el latido del canal las mantiene vivas).
  const turnos = JSON.stringify(estado.turnos);
  if (forzar || turnos !== enviado) {
    enviado = turnos;
    canal.enviar(estado);
  }
  if (env.RELAY_URL && env.RELAY_CLAVE) {
    const url = new URL("/api/estado", env.RELAY_URL);
    const clave = env.RELAY_CLAVE;
    cola = cola.then(() => publicar(url, clave, estado));
    await cola;
  }
}

async function publicar(url: URL, clave: string, estado: EstadoPantalla): Promise<void> {
  try {
    const r = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${clave}` },
      body: JSON.stringify(estado),
      signal: AbortSignal.timeout(TIMEOUT_RELAY_MS),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (relayCaido) logger.info({ relay: url.origin }, "Relay de la pantalla pública: conectado de nuevo");
    relayCaido = false;
  } catch (err) {
    // Un aviso por corte, no uno cada 30 s.
    if (!relayCaido) logger.warn({ err, relay: url.origin }, "No se pudo publicar en el relay de la pantalla pública");
    relayCaido = true;
  }
}
