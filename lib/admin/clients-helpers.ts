import { contentProgressLabel } from "@/lib/portal/progress-display";
import { cancellationReasonLabel, deriveCancellationState, isChurned } from "@/lib/portal/cancellation";
import type { SubscriptionStatus } from "@/lib/supabase/types";
import { dayLabel, daysBetween } from "@/lib/admin/date-helpers";
import { mexicoDay } from "@/lib/calendar-day";
import { decodePlainText } from "@/lib/admin/plain-text";
import { formatMXN } from "@/lib/admin/finance-helpers";
import { BADGE_TONE } from "@/lib/ui/badge-tones";

/**
 * La celda de cobro, para el listado y la ficha. Enumera los estados que SÍ cobran, para que un
 * estado nuevo no anuncie cobros. "Acceso hasta" y no "termina el": una cancelada conserva su
 * `current_period_end` viejo.
 */
const BILLING_STATUSES: readonly SubStatus[] = ["active", "trialing", "past_due"];

export function nextChargeCell(sub: {
  status: SubStatus;
  cancel_at_period_end?: boolean | null;
  current_period_end: string | null;
  price_mxn: number;
}): { kind: "charge" | "ending"; label: string; value: string } {
  const bills = BILLING_STATUSES.includes(sub.status) && sub.cancel_at_period_end !== true;

  if (!sub.current_period_end) {
    return bills
      ? { kind: "charge", label: "Próximo cobro", value: "—" }
      : { kind: "ending", label: "Acceso hasta", value: "—" };
  }
  const date = dayLabel(mexicoDay(sub.current_period_end));
  return bills
    ? { kind: "charge", label: "Próximo cobro", value: `${date} · ${formatMXN(sub.price_mxn)}` }
    : { kind: "ending", label: "Acceso hasta", value: date };
}

/** Todos los status que acepta la base, derivados de `types.ts` (regla 8). */
export type SubStatus = SubscriptionStatus;

/** "Último mes" y "En cancelación" son cohortes aún activas: una se gradúa, la otra se va. */
export type StatusFilter =
  | "Activas"
  | "Vencidas"
  | "Canceladas"
  | "Completadas"
  | "Último mes"
  | "En cancelación"
  | "Sin actividad"
  | "En prueba"
  | "Pausadas"
  | "Incompletas"
  | "Expiradas"
  | null;

/** Etiquetas compartidas por las pills, el validador de la URL y los enlaces del dashboard. */
export const COHORT_FILTER = {
  /** Plazo fijo en su último mes ya pagado: se gradúa. */
  completing: "Último mes",
  /** Baja voluntaria agotando su periodo. */
  cancelling: "En cancelación",
} as const;

/** Las pills de estado, en orden. Aquí porque `parseStatusFilter` valida la URL contra la misma lista. */
export const STATUS_FILTERS: Exclude<StatusFilter, null>[] = [
  "Activas",
  "Vencidas",
  "Canceladas",
  "Completadas",
  COHORT_FILTER.completing,
  COHORT_FILTER.cancelling,
  "Sin actividad",
  // Un status cada una.
  "En prueba",
  "Pausadas",
  "Incompletas",
  "Expiradas",
];

/** El `?status=` de la URL como filtro válido, o null: lo desconocido se ignora. */
export function parseStatusFilter(raw: string | string[] | undefined): StatusFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  return STATUS_FILTERS.find((f) => f === value) ?? null;
}

/** El `?program=` de la URL como programa existente, o "Todas". La lista válida la da quien llama. */
export function parseProgramFilter(
  raw: string | string[] | null | undefined,
  programs: readonly string[]
): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return "Todas";
  return programs.find((p) => p === value) ?? "Todas";
}

/** La URL es la única fuente de los filtros; "sin filtro" quita su parámetro. */
export function buildClientFilterQuery(
  filters: { status: StatusFilter; program: string },
  current: string | URLSearchParams
): string {
  const q = new URLSearchParams(current);
  if (filters.status) q.set("status", filters.status);
  else q.delete("status");
  if (filters.program && filters.program !== "Todas") q.set("program", filters.program);
  else q.delete("program");
  return q.toString();
}

/** Umbral por defecto (días) del filtro "Sin actividad". */
export const INACTIVITY_THRESHOLD_DAYS = 10;

export interface ClientListRow {
  profile_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  program_name: string;
  variant_name: string;
  enrollment_date: string;       // ISO date
  current_period_end: string | null; // ISO
  price_mxn: number;
  status: SubStatus;
  cancel_at_period_end: boolean;
  /** Con la bandera, dice si el final está programado; lo lee `isCompletionScheduled`. */
  completed_at: string | null;
  last_activity_date: string | null; // max progress_logs.log_date (YYYY-MM-DD) o null
}

/** Inactivo si su última actividad fue hace ≥ thresholdDays, o nunca. `now` viene del servidor. */
export function isInactive(
  lastActivityDate: string | null,
  now: string,
  thresholdDays: number
): boolean {
  if (lastActivityDate === null) return true;
  return daysBetween(lastActivityDate, now) >= thresholdDays;
}

export function filterClients(
  rows: ClientListRow[],
  opts: { query: string; program: string; status: StatusFilter; now: string }
): ClientListRow[] {
  const q = opts.query.trim().toLowerCase();
  return rows.filter((r) => {
    if (q && !(`${r.full_name} ${r.email}`.toLowerCase().includes(q))) return false;
    if (opts.program !== "Todas" && r.program_name !== opts.program) return false;
    if (opts.status === "Activas" && r.status !== "active") return false;
    if (opts.status === "Vencidas" && r.status !== "past_due" && r.status !== "unpaid") return false;
    if (opts.status === "Canceladas" && r.status !== "canceled") return false;
    // Terminar no es cancelar: filtro propio, para ver a quién ofrecerle Extra.
    if (opts.status === "Completadas" && r.status !== "completed") return false;
    // `trialing` no se pliega en "Activas" ni `incomplete_expired` en "Canceladas".
    if (opts.status === "En prueba" && r.status !== "trialing") return false;
    if (opts.status === "Pausadas" && r.status !== "paused") return false;
    if (opts.status === "Incompletas" && r.status !== "incomplete") return false;
    if (opts.status === "Expiradas" && r.status !== "incomplete_expired") return false;
    // Cohortes aún activas, con la misma derivación que el portal y el dashboard.
    if (opts.status === "Último mes" || opts.status === "En cancelación") {
      // Necesario: `deriveCancellationState` devuelve "completing" para cualquier status con las dos señales.
      if (r.status !== "active") return false;
      const kind = deriveCancellationState({
        status: r.status,
        cancelAtPeriodEnd: r.cancel_at_period_end,
        completedAt: r.completed_at,
      }).kind;
      const wanted = opts.status === "Último mes" ? "completing" : "grace";
      if (kind !== wanted) return false;
    }
    if (opts.status === "Sin actividad") {
      const paying = r.status === "active" || r.status === "trialing";
      if (!paying || !isInactive(r.last_activity_date, opts.now, INACTIVITY_THRESHOLD_DAYS)) return false;
    }
    return true;
  });
}

export interface SubLike {
  status: SubStatus;
  current_period_end: string | null;
  enrollment_date: string;
  created_at: string;
}

export function pickPrimarySubscription<T extends SubLike>(subs: T[]): T | null {
  if (subs.length === 0) return null;
  const actives = subs.filter((s) => s.status === "active");
  if (actives.length > 0) {
    return actives.reduce((best, s) =>
      (s.current_period_end ?? "") > (best.current_period_end ?? "") ? s : best
    );
  }
  return subs.reduce((best, s) =>
    s.enrollment_date > best.enrollment_date ? s : best
  );
}

/** El progreso como lo ve Aura: lo mismo que el portal de la cliente. */
export function subscriptionProgressLabel(
  sub: {
    months_elapsed: number;
    content_ordinal: number;
    content_loops: number;
    rung_name: string | null;
    status?: string;
  },
  program: { billing_model: string; duration_months: number | null }
): string {
  return contentProgressLabel({
    billingModel: program.billing_model,
    durationMonths: program.duration_months,
    monthsElapsed: sub.months_elapsed,
    rungName: sub.rung_name,
    contentOrdinal: sub.content_ordinal,
    contentLoops: sub.content_loops,
    status: sub.status,
  }).text;
}

export function canDeleteClient(
  subs: { status: SubStatus }[]
): { ok: boolean; reason?: string } {
  // Terminales: nunca pasan a `canceled`, así que contarlas vivas impediría borrar a la cliente.
  // `paused` e `incomplete` sí siguen vivas: pueden volver a cobrar.
  const DEAD: readonly SubStatus[] = ["canceled", "completed", "incomplete_expired"];
  const live = subs.some((s) => !DEAD.includes(s.status));
  if (live) {
    return { ok: false, reason: "Tiene una suscripción activa. Cancélala en Stripe antes de eliminar." };
  }
  return { ok: true };
}

/**
 * Etiqueta y colores de un status. Clave `string` con fallback (regla 8): un status que la UI no
 * conoce se ve crudo en vez de tirar el listado.
 */
// Colores de BADGE_TONE. Ámbar = todavía puede cobrar; gris = terminó sin logro.
const STATUS_PRESENTATION: Record<string, { label: string; bg: string; color: string }> = {
  active: { label: "Activa", ...BADGE_TONE.success },
  trialing: { label: "Prueba", ...BADGE_TONE.lavender },
  past_due: { label: "Pago fallido", ...BADGE_TONE.danger },
  unpaid: { label: "Impaga", ...BADGE_TONE.warning },
  canceled: { label: "Cancelada", ...BADGE_TONE.neutral },
  // Un logro, no una baja: verde como la activa.
  completed: { label: "Completada", ...BADGE_TONE.success },
  paused: { label: "Pausada", ...BADGE_TONE.warning },
  incomplete: { label: "Incompleta", ...BADGE_TONE.warning },
  incomplete_expired: { label: "Expirada", ...BADGE_TONE.neutral },
};

export function statusBadge(status: string): { label: string; bg: string; color: string } {
  return (
    STATUS_PRESENTATION[status] ?? {
      // Valor crudo: feo, pero mejor que una tabla en blanco.
      label: status,
      ...BADGE_TONE.neutral,
    }
  );
}

/** La fila de encuesta de salida, tal como llega de `cancellation_surveys`. */
export interface CancellationSurveyLike {
  /** `string`: el CHECK de la base puede ir por delante de la unión. */
  reason: string;
  detail: string | null;
}

export interface CancellationCell {
  badge: { label: string; bg: string; color: string };
  reason: string;
}

const NO_REASON_RECORDED = "Sin motivo registrado";

/**
 * Cómo anuncia la ficha que una cliente se fue. Sólo `isChurned`: `cancel_at_period_end` y
 * `completed_at` también los traen quien está en su último mes o ya se graduó (ADR 0003, 0004).
 */
export function cancellationCell(
  // Se piden y no se leen, a propósito: la decisión no debe depender de ellas.
  sub: { status: SubStatus; completed_at: string | null; cancel_at_period_end: boolean },
  survey: CancellationSurveyLike | null
): CancellationCell | null {
  if (!isChurned(sub.status)) return null;

  // Se guardó escapado y React escapa otra vez: sin decodificar, Aura vería `&quot;` (regla 18).
  const detail = survey ? decodePlainText(survey.detail ?? "").trim() : "";
  const reason = survey
    ? cancellationReasonLabel(survey.reason) + (detail ? ` · ${detail}` : "")
    : // Sin encuesta (baja desde Stripe o anterior a la migración 011), distinto de `prefiero_no_decir`.
      NO_REASON_RECORDED;

  return { badge: statusBadge(sub.status), reason };
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function clientsToCSV(rows: ClientListRow[]): string {
  // Encabezado y fila son posicionales: añadir una columna a uno solo desalinea el CSV.
  // `last_activity_date` va crudo: una hoja de cálculo ordena por fecha, y "hace 21 días" caduca.
  const header = "Nombre,Email,Programa,Variante,Estado,Inscripción,Último acceso";
  const lines = rows.map((r) =>
    [r.full_name, r.email, r.program_name, r.variant_name, statusBadge(r.status).label, r.enrollment_date, r.last_activity_date ?? ""]
      .map(csvCell)
      .join(",")
  );
  return [header, ...lines].join("\n");
}
