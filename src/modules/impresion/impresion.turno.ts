import { ALINEAR_CENTRO, AVANZAR_Y_CORTAR, INICIAR, NEGRITA_NO, NEGRITA_SI, aBytes, ascii, tamano } from "./impresion.escpos.js";

/**
 * Ticket de turno, lo más corto posible: el nombre del comercio y el código grande.
 *
 *   FERRETERIA EL HALCON
 *           A12
 *
 * El código va a 4x: con hasta 4 caracteres ocupa 16 columnas y entra también en papel de 58 mm.
 */
export function ticketTurno(codigo: string): Buffer {
  return aBytes(
    INICIAR +
      ALINEAR_CENTRO +
      NEGRITA_SI +
      "FERRETERIA EL HALCON\n" +
      tamano(4, 4) +
      `${ascii(codigo)}\n` +
      tamano(1, 1) +
      NEGRITA_NO +
      AVANZAR_Y_CORTAR,
  );
}
