import { formatoTicket } from "../../lib/fechas.js";
import { formatoGuaranies } from "../../lib/montos.js";
import type { CuponParaImpresion } from "../cupon/cupon.model.js";

/** Columnas de la impresora térmica de 80 mm (fuente A). */
export const ANCHO = 48;

// Comandos ESC/POS.
const ESC = "\x1b";
const GS = "\x1d";
const INICIAR = `${ESC}@`;
const ALINEAR_IZQUIERDA = `${ESC}a\x00`;
const ALINEAR_CENTRO = `${ESC}a\x01`;
const CORTAR = `${GS}V\x00`;

/** Texto imprimible: sin tildes ni caracteres fuera del ASCII visible (Ñ → N). */
export function ascii(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "");
}

function linea(texto: string): string {
  return `${ascii(texto).slice(0, ANCHO)}\n`;
}

/** Serie impresa en cada ticket: id del cupón con 8 dígitos y número de ticket (`00000042-3`). */
export function serie(cuponId: number, numero: number): string {
  return `${String(cuponId).padStart(8, "0")}-${numero}`;
}

/** Un ticket ESC/POS (`numero` de `cupon.cantidadCupon`), en texto de un byte por carácter. */
export function ticket(cupon: CuponParaImpresion, numero: number): string {
  const separador = "=".repeat(ANCHO);
  const { cliente } = cupon;
  return (
    INICIAR +
    ALINEAR_CENTRO +
    "EL HALCON SORTEOS\n" +
    `${separador}\n` +
    ALINEAR_IZQUIERDA +
    linea(`${cliente.nombres} ${cliente.apellidos}`.toUpperCase()) +
    linea(`CI: ${cliente.documento}`) +
    linea((cliente.ciudad ?? "-").toUpperCase()) +
    linea(cliente.telefono ?? "-") +
    linea(`${formatoTicket(cupon.creadoEl)} ${formatoGuaranies(cupon.montoCompra)}`) +
    ALINEAR_CENTRO +
    `${separador}\n` +
    `CUPON ${numero} DE ${cupon.cantidadCupon}\n` +
    `SERIE: ${serie(cupon.id, numero)}\n` +
    `${separador}\n` +
    "\n\n\n" +
    CORTAR
  );
}

/** Los tickets del cupón, del 1 al `limite`, listos para mandar a la impresora en modo raw. */
export function tickets(cupon: CuponParaImpresion, limite: number): Buffer {
  let contenido = "";
  for (let i = 1; i <= limite; i++) contenido += ticket(cupon, i);
  return Buffer.from(contenido, "latin1");
}
