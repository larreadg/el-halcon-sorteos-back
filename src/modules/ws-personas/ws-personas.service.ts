import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { respuestaPersonaSchema } from "./ws-personas.schema.js";
import type { PersonaDelRegistro } from "./ws-personas.schema.js";

// Integración con el registro de personas del MSPBS: toda la llamada HTTP vive acá y el resto del
// sistema no conoce la API. El host es fijo: ningún dato de la solicitud elige adónde se conecta el back.

const URL_PERSONAS = "https://ws.mspbs.gov.py/api/getPersonas.php";

/** Tope de la consulta. */
const TIMEOUT_MS = 10_000;

/**
 * `disponible: false`: el registro no respondió, respondió con error o con algo inesperado; no se sabe
 * si la cédula existe. `persona: null`: el registro respondió que no la tiene.
 */
export type ConsultaPersona = { disponible: false } | { disponible: true; persona: PersonaDelRegistro | null };

const NO_DISPONIBLE: ConsultaPersona = { disponible: false };

function autorizacion(): string {
  return `Basic ${Buffer.from(`${env.WS_PERSONAS_USER}:${env.WS_PERSONAS_USER_PW}`).toString("base64")}`;
}

/**
 * Nombres y apellidos de una cédula. Nunca lanza: una falla del registro se informa como no
 * disponible y se registra en el log sin la cédula ni las credenciales.
 */
export async function buscarPorCedula(cedula: string): Promise<ConsultaPersona> {
  const url = `${URL_PERSONAS}?${new URLSearchParams({ cedula }).toString()}`;
  let respuesta: Response;
  try {
    respuesta = await fetch(url, {
      headers: { Authorization: autorizacion(), Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      // Una redirección llevaría las credenciales a otro lado.
      redirect: "error",
    });
  } catch (err) {
    logger.warn({ motivo: err instanceof Error ? err.name : "desconocido" }, "Registro de personas: sin respuesta");
    return NO_DISPONIBLE;
  }
  if (!respuesta.ok) {
    logger.warn({ status: respuesta.status }, "Registro de personas: respuesta con error");
    return NO_DISPONIBLE;
  }

  const texto = await respuesta.text();
  // El registro responde vacío cuando no tiene la cédula.
  if (texto.trim() === "") return { disponible: true, persona: null };

  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    logger.warn("Registro de personas: respuesta que no es JSON");
    return NO_DISPONIBLE;
  }
  const persona = respuestaPersonaSchema.safeParse(cuerpo);
  if (!persona.success) {
    logger.warn("Registro de personas: respuesta con un formato inesperado");
    return NO_DISPONIBLE;
  }
  return { disponible: true, persona: persona.data };
}
