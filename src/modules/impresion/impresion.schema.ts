import { z } from "zod";

export const cuponIdParamsSchema = z.object({
  id: z.coerce.number({ message: "Id inválido" }).int({ message: "Id inválido" }).positive({ message: "Id inválido" }),
});
