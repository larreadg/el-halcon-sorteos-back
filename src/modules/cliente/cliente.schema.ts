import { z } from "zod";

export const documentoParamsSchema = z.object({
  documento: z.string().trim().regex(/^\d{1,20}$/, { message: "Documento inválido" }),
});

export const idParamsSchema = z.object({
  id: z.coerce.number({ message: "Id inválido" }).int({ message: "Id inválido" }).positive({ message: "Id inválido" }),
});

/** Texto opcional: vacío o solo espacios se guarda como `null`. */
function opcional(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((valor) => (valor ? valor : null));
}

function requerido() {
  return z
    .string({ message: "Nombres y apellidos son requeridos" })
    .trim()
    .min(1, { message: "Nombres y apellidos son requeridos" })
    .max(100);
}

export const actualizarClienteSchema = z.object({
  nombres: requerido(),
  apellidos: requerido(),
  telefono: opcional(20),
  ciudad: opcional(100),
});

export type ActualizarClienteInput = z.infer<typeof actualizarClienteSchema>;
