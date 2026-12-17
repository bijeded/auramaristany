// Reglas puras de los mensajes automáticos: sin base ni reloj (`today` se inyecta). Es toda la
// lógica de riesgo del cron; la ruta sólo autentica, orquesta y reporta.
import { addDays, mexicoDay, storedDay, type CalendarDay } from "@/lib/calendar-day";
import { getCurrentDayKey, type DayOfWeek } from "@/lib/content/access";
import {
  INACTIVITY_THRESHOLD_DAYS,
  isInactive,
  type SubStatus,
} from "@/lib/admin/clients-helpers";
import { subscriptionGrantsAccess } from "@/lib/content/subscription-access";
import { isCompletionScheduled } from "@/lib/portal/cancellation";
import type { NoticeRule } from "@/lib/supabase/types";

export interface NoticeCandidate {
  profile_id: string;
  email: string;
  full_name: string | null;
  status: SubStatus;
  cancel_at_period_end: boolean;
  /** Distingue "se va" de "está en su último mes pagado". */
  completed_at?: string | null;
  /** timestamptz del inicio del periodo de facturación vigente. */
  current_period_start: string;
  /** date (YYYY-MM-DD); centinela de la clave cuando nunca hubo actividad. */
  enrollment_date: string;
  /** Serie del mes en curso, ya resuelta por la capa de queries (puntero de contenido). */
  series_id: string | null;
  /** max(progress_logs.log_date). */
  last_activity_date: string | null;
  has_future_call: boolean;
}

export interface NoticeTemplate {
  subject: string;
  body: string;
  is_active: boolean;
}

export type NoticeTemplates = Record<NoticeRule, NoticeTemplate>;

export interface NoticeIntent {
  profile_id: string;
  email: string;
  rule: NoticeRule;
  period_key: string;
  subject: string;
  body: string;
}

/** Clave de una celda de contenido con bloque "agendar". */
export function agendarCellKey(seriesId: string, weekNumber: number, dayOfWeek: string): string {
  return `${seriesId}|W${weekNumber}|${dayOfWeek}`;
}

/** Clave del ledger de deduplicación. */
export function sentKey(profileId: string, rule: NoticeRule, periodKey: string): string {
  return `${profileId}|${rule}|${periodKey}`;
}

/**
 * Clave del recordatorio de agenda: inicio del periodo + semana de la rejilla. Por semana y no por
 * celda: quien empieza a mitad de una ventana la recorre en dos tramos, y recibiría dos avisos.
 * Distingue W1 de W3, y los días 29-31 (W4 topada) dan la misma clave.
 */
export function bookingPeriodKey(candidate: NoticeCandidate, today: CalendarDay): string {
  const key = getCurrentDayKey(candidate.current_period_start, today);
  return `${mexicoDay(candidate.current_period_start)}:W${key.week_number}`;
}

/** Anclada a la última actividad: un aviso por racha de silencio. */
export function inactivityPeriodKey(candidate: NoticeCandidate): string {
  return candidate.last_activity_date ?? `never:${storedDay(candidate.enrollment_date)}`;
}

/**
 * ¿La celda de la clienta en `day` tiene bloque "agendar"? Una fecha anterior al inicio del
 * periodo no tiene celda (regla 17): `getCurrentDayKey` la resolvería a W1.
 */
function hasAgendarBlock(
  candidate: NoticeCandidate,
  cells: Set<string>,
  day: CalendarDay
): boolean {
  if (!candidate.series_id) return false;
  if (day < mexicoDay(candidate.current_period_start)) return false;
  const key = getCurrentDayKey(candidate.current_period_start, day);
  return cells.has(agendarCellKey(candidate.series_id, key.week_number, key.day_of_week as DayOfWeek));
}

/**
 * ¿Hoy es el primer día de una ventana de agenda para esta clienta? La define el contenido (celdas
 * semana/día), no el calendario: cada clienta la recorre desde su `current_period_start`.
 */
export function isFirstDayOfAgendarRun(
  candidate: NoticeCandidate,
  cells: Set<string>,
  today: CalendarDay
): boolean {
  if (!hasAgendarBlock(candidate, cells, today)) return false;
  return !hasAgendarBlock(candidate, cells, addDays(today, -1));
}

/**
 * Sustituye los placeholders de la lista blanca; uno desconocido se deja literal.
 * ⚠ La lista blanca es una frontera: el cuerpo sale por correo. Nunca interpolar progreso, salud ni cobro.
 */
export function renderTemplate(body: string, fullName: string | null): string {
  const firstName = fullName?.trim().split(/\s+/)[0] ?? "";
  // Reemplazo por función: en una cadena, `$&` o `$1` de un nombre editado por la clienta se interpretarían.
  const rendered = body.replace(/\{nombre\}/g, () => firstName);
  if (firstName) return rendered;
  // Un nombre vacío dejaría "Hola :": se recogen puntuación y espacios, sin `trim()` (borraría saltos de línea).
  return rendered.replace(/ +([:,;.!?])/g, "$1").replace(/ {2,}/g, " ");
}

/**
 * Tope de avisos por corrida: si una regla se dispara para demasiadas, la corrida aborta sin enviar.
 * Configurable según el padrón; un valor inválido cae al predeterminado.
 */
export const DEFAULT_MAX_NOTICES_PER_RUN = 200;

export function resolveMaxPerRun(raw: string | undefined): number {
  const parsed = Number(raw);
  return raw !== undefined && raw !== "" && Number.isFinite(parsed) && parsed > 0
    ? Math.floor(parsed)
    : DEFAULT_MAX_NOTICES_PER_RUN;
}

/** Las `period_key` que hoy podrían generarse, para acotar la lectura del ledger (sobre-aproximación). */
export function candidatePeriodKeys(candidates: NoticeCandidate[], today: CalendarDay): string[] {
  const keys = new Set<string>();
  for (const c of candidates) {
    keys.add(bookingPeriodKey(c, today));
    keys.add(inactivityPeriodKey(c));
  }
  return Array.from(keys);
}

/** Decide qué avisos corresponden hoy. Pura: devuelve intenciones y no escribe nada. */
export function evaluateNotices(
  candidates: NoticeCandidate[],
  agendarCells: Set<string>,
  sentKeys: Set<string>,
  templates: NoticeTemplates,
  today: CalendarDay
): NoticeIntent[] {
  const intents: NoticeIntent[] = [];

  for (const c of candidates) {
    if (!subscriptionGrantsAccess(c.status)) continue;
    // Quien decidió irse no recibe avisos; quien está en su último mes de plazo fijo, sí.
    const finishing = isCompletionScheduled({
      completedAt: c.completed_at,
      cancelAtPeriodEnd: c.cancel_at_period_end,
    });
    if (c.cancel_at_period_end && !finishing) continue;

    const push = (rule: NoticeRule, periodKey: string) => {
      const tpl = templates[rule];
      if (!tpl?.is_active) return;
      if (sentKeys.has(sentKey(c.profile_id, rule, periodKey))) return;
      intents.push({
        profile_id: c.profile_id,
        email: c.email,
        rule,
        period_key: periodKey,
        // El asunto también admite {nombre}.
        subject: renderTemplate(tpl.subject, c.full_name),
        body: renderTemplate(tpl.body, c.full_name),
      });
    };

    // Regla A — recordatorio de agenda. No a `past_due`: no es momento, y Stripe ya le escribe.
    if (c.status !== "past_due" && !c.has_future_call && isFirstDayOfAgendarRun(c, agendarCells, today)) {
      push("booking_reminder", bookingPeriodKey(c, today));
    }

    // Regla B — inactividad. `past_due` sí: conserva acceso, y es cuando conviene reenganchar.
    if (isInactive(c.last_activity_date, today, INACTIVITY_THRESHOLD_DAYS)) {
      push("inactivity_nudge", inactivityPeriodKey(c));
    }
  }

  return intents;
}
