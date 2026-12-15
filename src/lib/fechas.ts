/** Zona horaria del negocio. Se guarda en UTC y se convierte solo al presentar. */
export const ZONA_HORARIA = "America/Asuncion";

const partes = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function enAsuncion(fecha: Date): Record<string, string> {
  return Object.fromEntries(partes.formatToParts(fecha).map((p) => [p.type, p.value]));
}

/** `YYYY-MM-DD HH:mm:ss` en hora de Asunción, el formato que el front recibía del back anterior. */
export function formatoFechaHora(fecha: Date): string {
  const p = enAsuncion(fecha);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

/** `DD/MM/YYYY HH:mm` en hora de Asunción, para los tickets. */
export function formatoTicket(fecha: Date): string {
  const p = enAsuncion(fecha);
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

/** Día calendario (`YYYY-MM-DD`) en hora de Asunción. */
export function diaLocal(fecha: Date): string {
  const p = enAsuncion(fecha);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Un día `YYYY-MM-DD` como `Date` a medianoche UTC, que es como Prisma lee y escribe `@db.Date`. */
export function diaComoDate(dia: string): Date {
  return new Date(`${dia}T00:00:00.000Z`);
}
