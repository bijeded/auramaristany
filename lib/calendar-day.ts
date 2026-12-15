// Qué día es para la plataforma. Único sitio que conoce la zona horaria y que
// convierte un momento en un día (ADR 0007). Puro: sirve en servidor y cliente.

export const PLATFORM_TIME_ZONE = "America/Mexico_City";

/**
 * Un día de calendario, "YYYY-MM-DD".
 *
 * El tipo está marcado para que un timestamp no pase por fecha: ambos son texto
 * y cortarlo por la "T" da el día de UTC, que desde las 18:00 de México ya es
 * mañana. Sólo se obtiene con `mexicoDay`, `storedDay` o `addDays`.
 */
export type CalendarDay = string & { readonly __brand: "CalendarDay" };

const dayParts = new Intl.DateTimeFormat("en-US", {
  timeZone: PLATFORM_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** El día que era en la Ciudad de México en ese momento. Para timestamps reales. */
export function mexicoDay(instant: Date | string): CalendarDay {
  // Por partes y no con el texto ya formateado: el orden depende del locale.
  const parts = dayParts.formatToParts(new Date(instant));
  const part = (type: "year" | "month" | "day") => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}` as CalendarDay;
}

/**
 * Un valor de la base que YA es una fecha (`log_date`, `taken_at`,
 * `enrollment_date`). No convierte nada.
 *
 * ⚠ También `invoices.invoice_date`: la columna es timestamptz, pero guarda una
 * fecha a medianoche UTC. Con `mexicoDay` saldría el día anterior.
 */
export function storedDay(value: string): CalendarDay {
  return value.slice(0, 10) as CalendarDay;
}

/** El día `n` días después (o antes, si es negativo). */
export function addDays(day: CalendarDay, n: number): CalendarDay {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10) as CalendarDay;
}
