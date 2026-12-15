// Comandos ESC/POS comunes a las térmicas. El texto que los acompaña tiene que ser ASCII (ver `ascii`).

const ESC = "\x1b";
const GS = "\x1d";

export const INICIAR = `${ESC}@`;
export const ALINEAR_IZQUIERDA = `${ESC}a\x00`;
export const ALINEAR_CENTRO = `${ESC}a\x01`;
export const NEGRITA_SI = `${ESC}E\x01`;
export const NEGRITA_NO = `${ESC}E\x00`;
/** Corte total, sin avanzar papel: el avance lo pone quien arma el ticket. */
export const CORTAR = `${GS}V\x00`;
/** Avanza lo justo hasta la cuchilla y corta (GS V 66 0): el mínimo de papel en blanco. */
export const AVANZAR_Y_CORTAR = `${GS}VB\x00`;

/** Tamaño del carácter: multiplicadores de ancho y alto, de 1 a 8 (GS ! n). */
export function tamano(ancho: number, alto: number): string {
  const a = Math.min(Math.max(Math.trunc(ancho), 1), 8) - 1;
  const h = Math.min(Math.max(Math.trunc(alto), 1), 8) - 1;
  return `${GS}!${String.fromCharCode((a << 4) | h)}`;
}

/** Texto imprimible: sin tildes ni caracteres fuera del ASCII visible (Ñ → N). */
export function ascii(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "");
}

/** Texto de un byte por carácter, listo para mandar a la impresora en modo raw. */
export function aBytes(contenido: string): Buffer {
  return Buffer.from(contenido, "latin1");
}
