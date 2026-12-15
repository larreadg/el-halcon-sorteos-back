import { z } from "zod";

// Respuesta del registro de personas del MSPBS. Es una entrada externa: se valida
// como cualquier otra. Solo se toman nombres y apellidos; el resto (fecha de nacimiento, género,
// nacionalidad) se descarta.

/** En mayúsculas, sin espacios al borde y con los repetidos reducidos a uno. */
function nombre() {
  return z
    .string()
    .transform((valor) => valor.trim().replace(/\s+/g, " ").toUpperCase())
    .pipe(z.string().min(1).max(100));
}

/** `null`: la cédula no está en el registro. */
export const respuestaPersonaSchema = z.union([
  z.null(),
  z.object({
    nombres: nombre(),
    apellidos: nombre(),
  }),
]);

export type PersonaDelRegistro = NonNullable<z.infer<typeof respuestaPersonaSchema>>;
