import { z } from "zod";

export const clienteIdParamsSchema = z.object({
  id: z.coerce.number({ message: "Id inválido" }).int({ message: "Id inválido" }).positive({ message: "Id inválido" }),
});

const MONTO_INVALIDO = "El monto de compra debe ser mayor a cero";

export const generarCuponesSchema = z.object({
  // Guaraníes, sin decimales.
  monto_compra: z.coerce
    .number({ message: MONTO_INVALIDO })
    .int({ message: "El monto de compra no puede tener decimales" })
    .positive({ message: MONTO_INVALIDO })
    .max(999_999_999_999_999, { message: "El monto de compra es demasiado grande" }),
});

export type GenerarCuponesInput = z.infer<typeof generarCuponesSchema>;
