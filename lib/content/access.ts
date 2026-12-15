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
 * Computes (week_number, day_of_week) for `today` within a Stripe billing period.
 * `currentPeriodStart` is the raw timestamp: it is placed on the same Mexico City
 * calendar as `today` here, so no caller can move one without the other (ADR 0007).
 * week_number is clamped to 4 (the model only defines weeks 1–4).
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

/**
 * Genera las claves de día para el calendario "Semana": hoy + los próximos
 * 7 días (máx. 8), recortados al periodo de facturación actual.
 * Los días futuros ≥ current_period_end se descartan (aún no pagados); hoy va
 * siempre, porque el día de la renovación Hoy sigue mostrando el entrenamiento.
 * La semana de cada día la resuelve getCurrentDayKey.
 */
export function getUpcomingDayKeys(
  currentPeriodStart: string,
  currentPeriodEnd: string | null,
  today: CalendarDay
): UpcomingDayKey[] {
  const end = currentPeriodEnd ? mexicoDay(currentPeriodEnd) : null;

  const keys: UpcomingDayKey[] = [];
  for (let i = 0; i < 8; i++) {
    const date = addDays(today, i);
    if (i > 0 && end !== null && date >= end) break; // siguiente periodo: fuera
    keys.push({ date, ...getCurrentDayKey(currentPeriodStart, date), isToday: i === 0 });
  }
  return keys;
}
