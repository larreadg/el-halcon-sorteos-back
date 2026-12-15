import { z } from "zod";

const pcId = z.coerce
  .number({ message: "PC inválida" })
  .int({ message: "PC inválida" })
  .positive({ message: "PC inválida" });

export const llamarSiguienteSchema = z.object({ pc_id: pcId });
export const atencionQuerySchema = z.object({ pc_id: pcId });

export type LlamarSiguienteInput = z.infer<typeof llamarSiguienteSchema>;
