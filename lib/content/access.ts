import { daysBetween } from "@/lib/admin/date-helpers";
import { addDays, mexicoDay, type CalendarDay } from "@/lib/calendar-day";

export type DayOfWeek =
  | "lunes"
  | "martes"
  | "miercoles"
  | "jueves"
  | "viernes"
  | "sabado"
  | "domingo";

const DAY_LABELS: Record<DayOfWeek, string> = {
  lunes: "Lunes",
  martes: "Martes",
  miercoles: "Miércoles",
  jueves: "Jueves",
  viernes: "Viernes",
  sabado: "Sábado",
  domingo: "Domingo",
};

/** El nombre visible de un `day_of_week`; un valor desconocido se muestra tal cual. */
export function dayLabel(dayOfWeek: string): string {
  return (DAY_LABELS as Record<string, string>)[dayOfWeek] ?? dayOfWeek;
}

export interface DayKey {
  week_number: number; // 1–4
  day_of_week: DayOfWeek;
}

// JS getUTCDay() → DayOfWeek (0=domingo, 1=lunes, …).
const JS_DAY_TO_DOW: DayOfWeek[] = [
  "domingo",
  "lunes",
  "martes",
  "miercoles",
  "jueves",
  "viernes",
  "sabado",
];

export function toDayOfWeek(day: CalendarDay): DayOfWeek {
  return JS_DAY_TO_DOW[new Date(`${day}T00:00:00Z`).getUTCDay()];
}

/**
 * (week_number, day_of_week) for `today` within a billing period. `currentPeriodStart` is placed on
 * the same Mexico City calendar as `today` here (ADR 0007). week_number is clamped to 4.
 */
export function getCurrentDayKey(
  currentPeriodStart: string,
  today: CalendarDay
): DayKey {
  const daysElapsed = Math.max(0, daysBetween(mexicoDay(currentPeriodStart), today));
  const week_number = Math.min(Math.floor(daysElapsed / 7) + 1, 4);
  return { week_number, day_of_week: toDayOfWeek(today) };
}

export interface UpcomingDayKey {
  date: CalendarDay;
  week_number: number; // 1–4 (clamped, same as getCurrentDayKey)
  day_of_week: DayOfWeek;
  isToday: boolean;
}

/** Días del calendario "Semana" cuando el periodo no lo recorta: hoy y los próximos 7. */
export const WEEK_WINDOW_DAYS = 8;

/**
 * Claves de día del calendario "Semana": hoy y los próximos 7 días, recortados al periodo pagado.
 * Hoy va siempre: el día de la renovación sigue mostrando su entrenamiento.
 */
export function getUpcomingDayKeys(
  currentPeriodStart: string,
  currentPeriodEnd: string | null,
  today: CalendarDay
): UpcomingDayKey[] {
  const end = currentPeriodEnd ? mexicoDay(currentPeriodEnd) : null;

  const keys: UpcomingDayKey[] = [];
  for (let i = 0; i < WEEK_WINDOW_DAYS; i++) {
    const date = addDays(today, i);
    if (i > 0 && end !== null && date >= end) break; // siguiente periodo: fuera
    keys.push({ date, ...getCurrentDayKey(currentPeriodStart, date), isToday: i === 0 });
  }
  return keys;
}
