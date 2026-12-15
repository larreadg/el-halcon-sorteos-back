import { z } from "zod";

export const idParamsSchema = z.object({
  id: z.coerce.number({ message: "Id inválido" }).int({ message: "Id inválido" }).positive({ message: "Id inválido" }),
});

const nombre = z
  .string({ message: "El nombre es requerido" })
  .trim()
  .min(1, { message: "El nombre es requerido" })
  .max(50, { message: "El nombre admite hasta 50 caracteres" })
  .transform((valor) => valor.toUpperCase());

export const crearPcSchema = z.object({
  nombre,
  activa: z.boolean({ message: "Activa debe ser verdadero o falso" }).default(true),
});

export const actualizarPcSchema = z.object({
  nombre,
  activa: z.boolean({ message: "Activa debe ser verdadero o falso" }),
});

export type CrearPcInput = z.infer<typeof crearPcSchema>;
export type ActualizarPcInput = z.infer<typeof actualizarPcSchema>;
