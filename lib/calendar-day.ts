// Único sitio que convierte un momento en un día de la plataforma (ADR 0007).

export const PLATFORM_TIME_ZONE = "America/Mexico_City";

/**
 * Día de calendario "YYYY-MM-DD". Marcado para que un timestamp no pase por fecha:
 * sólo sale de `mexicoDay`, `storedDay` o `addDays`.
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
 * Un valor de la base que ya es fecha (`log_date`, `taken_at`, `enrollment_date`).
 * ⚠ También `invoices.invoice_date`: timestamptz a medianoche UTC; con `mexicoDay` daría el día anterior.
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
