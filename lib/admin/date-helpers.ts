import type { CalendarDay } from "@/lib/calendar-day";

export function monthKey(iso: string): string {
  return iso.slice(0, 7); // "YYYY-MM"
}

export function monthLabel(key: string): string {
  const d = new Date(`${key}-01T12:00:00`);
  const s = d.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "8 jun 2026". Quien llama decide si es un momento (`mexicoDay`) o una fecha guardada (`storedDay`). */
export function dayLabel(day: CalendarDay): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString("es-MX", {
    day: "numeric", month: "short", year: "numeric",
  });
}

/** Días completos entre dos fechas date-only, en UTC. Ignora la hora si viene un ISO completo. */
export function daysBetween(fromISO: string, toISO: string): number {
  const from = Date.parse(`${fromISO.slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${toISO.slice(0, 10)}T00:00:00Z`);
  return Math.floor((to - from) / 86_400_000);
}

/** "hoy" · "ayer" · "hace N días" respecto a `now`, que viene del servidor como en `isInactive`. */
export function relativeDayLabel(iso: string, now: string): string {
  const days = daysBetween(iso, now);
  // Una fecha futura sólo puede ser un dato adelantado: se redondea a hoy.
  if (days <= 0) return "hoy";
  if (days === 1) return "ayer";
  return `hace ${days} días`;
}

/** "Lunes, 8 de junio" — sin año, capitalizado. Encabezados del portal. */
export function weekdayLabel(day: CalendarDay): string {
  const date = new Date(`${day}T12:00:00`);
  const s = date.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "Lun 8 de jun": filas de la Semana y del historial. */
export function shortWeekdayLabel(day: CalendarDay): string {
  const date = new Date(`${day}T12:00:00`);
  const s = date.toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "8 de junio de 2026" — con año. Usado en SubscriptionCard. */
export function longDateLabel(day: CalendarDay): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString("es-MX", {
    day: "numeric", month: "long", year: "numeric",
  });
}
