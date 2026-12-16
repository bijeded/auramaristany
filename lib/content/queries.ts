import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  getCurrentDayKey,
  getUpcomingDayKeys,
} from "./access";
import { ACCESS_STATES } from "./subscription-access";
import { serverToday } from "./server-today";
import type { DayKey, UpcomingDayKey } from "./access";
import { seriesAtOrdinal, type CurriculumEntry } from "./curriculum";
import { resolveContentPosition } from "./ladder";
import {
  contentProgressLabel,
  repeatMarker,
  type ContentProgress,
} from "@/lib/portal/progress-display";
import type { CalendarDay } from "@/lib/calendar-day";
import type { Json } from "@/lib/supabase/types";

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: string;
  work_seconds?: number; // presente = por tiempo; ausente = por repeticiones (sets-reps-label.ts)
  rest_seconds: number;
  notes?: string;
  video_url?: string;
  metrics: string[]; // e.g. ['reps_done', 'weight_kg']
}

export interface DayBlock {
  id: string;
  block_type: "text" | "youtube" | "pdf" | "image" | "exercise_list" | "cardio_zone2" | "agendar";
  sort_order: number;
  content: Record<string, unknown>;
}

export interface ProgressLog {
  id: string;
  completed: boolean;
  exercises_done: Record<string, unknown> | null;
  general_notes: string | null;
  updated_at: string;
}

/** El mes de contenido de la cliente y en qué celda cae hoy, haya día o no. */
export interface ContentMonth {
  seriesId: string;
  today: CalendarDay; // puede no ser la fecha real en desarrollo
  currentDayKey: DayKey;
  /** Cómo se le cuenta dónde va: "Avanzado · Mes 2" o "Mes 3 de 6". */
  progress: ContentProgress;
  /** "Repitiendo Mes N" mientras dé vueltas, `null` si no. */
  repeatLabel: string | null;
  programSlug: string;
  subscriptionId: string;
}

export interface TodayContent
  extends Pick<
    ContentMonth,
    "currentDayKey" | "progress" | "repeatLabel" | "programSlug" | "subscriptionId"
  > {
  day: {
    id: string;
    week_number: number;
    day_of_week: string;
    workout_focus: string | null;
    title: string;
    description: string | null;
    day_type: string;
    duration_minutes: number | null;
  };
  blocks: DayBlock[];
  existingLog: ProgressLog | null;
  effectiveDate: string; // "YYYY-MM-DD" — may differ from real date in dev
}

// Raw types for complex Supabase selects (Relationships not defined in Database type)
interface SubRow {
  id: string;
  // Sólo para la etiqueta de progreso de un programa de plazo fijo ("Mes 3 de
  // 6"), que mide tiempo cobrado. El CONTENIDO se direcciona con el puntero
  // (content_variant_id/content_ordinal), nunca con esto.
  months_elapsed: number;
  content_variant_id: string | null;
  content_ordinal: number;
  content_loops: number;
  current_period_start: string | null;
  program_variant_id: string;
  program_variants: {
    program_id: string;
    programs: { slug: string; billing_model: string; duration_months: number | null };
  };
}

// La posición vive en el mapeo (`variant_series_map.ordinal`), así que ya no
// hace falta unir con `program_series` para resolver el mes.
type VariantSeriesRow = CurriculumEntry;

interface DayRow {
  id: string;
  week_number: number;
  day_of_week: string;
  workout_focus: string | null;
  title: string;
  description: string | null;
  day_type: string;
  duration_minutes: number | null;
}

interface BlockRow {
  id: string;
  block_type: string;
  sort_order: number;
  content: Record<string, unknown>;
}

interface LogRow {
  id: string;
  completed: boolean;
  exercises_done: Record<string, unknown> | null;
  general_notes: string | null;
  updated_at: string;
}

/**
 * Resolves the client's content month. Null when they have no access-granting
 * subscription or no published series at their position.
 *
 * `cache()`: "Hoy" lo pide para el banner y `getTodayContent` otra vez para el
 * día; dentro de una misma petición es una sola lectura.
 */
export const getContentMonth = cache(async function getContentMonth(
  userId: string
): Promise<ContentMonth | null> {
  const supabase = await createClient();
  const today = serverToday();

  // 1. Active subscription with program slug
  //
  // ⚠ `program_variants!program_variant_id` no es adorno: desde la migración 016
  // la suscripción tiene DOS claves foráneas a `program_variants`
  // (`program_variant_id` y `content_variant_id`) y PostgREST resuelve el embed
  // por relación, no por columna. Sin la pista devuelve un error en vez de
  // filas, y como aquí sólo se mira `!sub`, el portal enseñaba día de descanso
  // a todo el mundo sin que nada fallara a gritos.
  const { data: rawSub } = await supabase
    .from("subscriptions")
    .select(
      `id, months_elapsed, content_variant_id, content_ordinal, content_loops, current_period_start, program_variant_id,
       program_variants!program_variant_id!inner ( program_id,
         programs!inner ( slug, billing_model, duration_months )
       )`
    )
    .eq("profile_id", userId)
    .in("status", ACCESS_STATES)
    .single();

  // keep: subscriptions JOIN program_variants!inner JOIN programs!inner — Supabase SDK
  // returns `never` for nested join shape without Relationships in Database type.
  const sub = rawSub as SubRow | null;
  if (!sub || !sub.current_period_start) return null;

  const programSlug = sub.program_variants.programs.slug;
  // El contenido se direcciona con el puntero de la suscripción, no con
  // `months_elapsed`: el peldaño en el que entrena puede no ser el que compró.
  const position = resolveContentPosition(sub);
  if (!position) return null;
  const dayKey = getCurrentDayKey(sub.current_period_start, today);

  // 2. Qué serie PUBLICADA ocupa esa posición en el currículo de ESTA variante.
  //
  // El filtro por `program_series.published` es explícito a propósito. Antes lo
  // hacía de rebote el join `program_series!inner`: la policy
  // `program_series_read_published` (001:352) oculta las series sin publicar a
  // las clientes, así que PostgREST descartaba la fila entera del mapeo. Al
  // resolver por `ordinal` ese join dejó de hacer falta — y con él se perdía la
  // única barrera que impedía servir una serie en borrador. Depender de un
  // efecto colateral de RLS para una regla de negocio es justo lo que lo hizo
  // invisible; aquí se dice en voz alta.
  const { data: rawVariantSeries } = await supabase
    .from("variant_series_map")
    .select("series_id, ordinal, program_series!inner ( published )")
    .eq("program_variant_id", position.variantId)
    .eq("program_series.published", true);

  // keep: variant_series_map JOIN program_series!inner — forma del join no inferida.
  const variantSeries = (rawVariantSeries ?? []) as unknown as VariantSeriesRow[];
  const seriesId = seriesAtOrdinal(variantSeries, position.ordinal);

  if (!seriesId) return null;

  // 2b. El nombre del peldaño en el que ENTRENA, para la etiqueta de progreso.
  //     Se pide aparte porque el join de arriba cuelga de `program_variant_id`
  //     (lo que compró), y las dos variantes pueden no ser la misma.
  const { data: rawRung } = await supabase
    .from("program_variants")
    .select("name")
    .eq("id", position.variantId)
    .maybeSingle();
  const rungName = (rawRung as { name: string } | null)?.name ?? null;

  const program = sub.program_variants.programs;
  const progress = contentProgressLabel({
    billingModel: program.billing_model,
    durationMonths: program.duration_months,
    monthsElapsed: sub.months_elapsed,
    rungName,
    contentOrdinal: position.ordinal,
    contentLoops: sub.content_loops,
  });

  return {
    seriesId,
    today,
    currentDayKey: dayKey,
    progress,
    repeatLabel: repeatMarker(sub.content_loops, position.ordinal),
    programSlug,
    subscriptionId: sub.id,
  };
});

/**
 * Fetches today's workout and its log. Null when there is no content month (see
 * `getContentMonth`) or no published program_day for today.
 */
export async function getTodayContent(
  userId: string
): Promise<TodayContent | null> {
  const month = await getContentMonth(userId);
  if (!month) return null;
  const { seriesId, today, currentDayKey, progress, repeatLabel, programSlug, subscriptionId } = month;
  const supabase = await createClient();

  // 1. Fetch today's program_day
  const { data: rawDay } = await supabase
    .from("program_days")
    .select(
      "id, week_number, day_of_week, workout_focus, title, description, day_type, duration_minutes"
    )
    .eq("series_id", seriesId)
    .eq("week_number", currentDayKey.week_number)
    .eq("day_of_week", currentDayKey.day_of_week)
    .eq("published", true)
    .single();

  // SDK types the simple select; cast to DayRow to align with the local interface.
  const day = rawDay as DayRow | null;
  if (!day) return null; // no day, or not yet published

  // 2. Fetch blocks ordered by sort_order
  const { data: rawBlocks } = await supabase
    .from("program_day_blocks")
    .select("id, block_type, sort_order, content")
    .eq("day_id", day.id)
    .order("sort_order");

  // SDK types the simple select; cast to BlockRow[] to align with the local interface.
  const blocks = rawBlocks as BlockRow[] | null;

  // 3. Load any existing progress log for today
  const { data: rawLog } = await supabase
    .from("progress_logs")
    .select("id, completed, exercises_done, general_notes:notes, updated_at")
    .eq("profile_id", userId)
    .eq("program_day_id", day.id)
    .eq("log_date", today)
    .maybeSingle();

  // SDK types the aliased select (general_notes:notes); cast to LogRow to align.
  const existingLog = rawLog as LogRow | null;

  return {
    day,
    blocks: (blocks ?? []) as DayBlock[],
    currentDayKey,
    progress,
    repeatLabel,
    programSlug,
    subscriptionId,
    existingLog,
    effectiveDate: today,
  };
}

// --- Calendario "Semana" (A12) ---

export interface WeekCalendarRow {
  date: string; // "YYYY-MM-DD"
  day_of_week: string;
  isToday: boolean;
  /** null = sin program_day visible para esa clave */
  title: string | null;
  day_type: string | null;
  workout_focus: string | null;
}

interface WeekDayRow {
  week_number: number;
  day_of_week: string;
  title: string;
  day_type: string;
  workout_focus: string | null;
}

/**
 * Filas del calendario de 7 días (/portal/semana): hoy + próximos 7 días,
 * recortado al periodo actual. Solo títulos/metadata — nunca bloques ni ids
 * (los días futuros no son navegables). A diferencia de getTodayContent,
 * NO filtra por `published` (decisión A12: el calendario muestra días sin
 * publicar; el entrenamiento del día conserva su filtro).
 */
export async function getWeekCalendar(
  userId: string
): Promise<WeekCalendarRow[] | null> {
  const supabase = await createClient();
  const today = serverToday();

  const { data: rawSub } = await supabase
    .from("subscriptions")
    .select(
      `id, content_variant_id, content_ordinal, current_period_start, current_period_end, program_variant_id`
    )
    .eq("profile_id", userId)
    .in("status", ACCESS_STATES)
    .single();

  const sub = rawSub as
    | (Pick<SubRow, "id" | "content_variant_id" | "content_ordinal" | "current_period_start" | "program_variant_id"> & {
        current_period_end: string | null;
      })
    | null;
  if (!sub || !sub.current_period_start) return null;

  const dayKeys = getUpcomingDayKeys(
    sub.current_period_start,
    sub.current_period_end,
    today
  );
  if (dayKeys.length === 0) return [];

  const position = resolveContentPosition(sub);
  if (!position) return null;
  // Mismo filtro explícito que en getTodayContent, y aquí importa más: este
  // calendario NO filtra `program_days.published` (decisión A12), así que la
  // serie era su único control de publicación.
  const { data: rawVariantSeries } = await supabase
    .from("variant_series_map")
    .select("series_id, ordinal, program_series!inner ( published )")
    .eq("program_variant_id", position.variantId)
    .eq("program_series.published", true);

  // keep: variant_series_map JOIN program_series!inner — forma del join no inferida.
  const variantSeries = (rawVariantSeries ?? []) as unknown as VariantSeriesRow[];
  const seriesId = seriesAtOrdinal(variantSeries, position.ordinal);
  if (!seriesId) return null;

  const weekNumbers = Array.from(new Set(dayKeys.map((k) => k.week_number)));
  const { data: rawDays } = await supabase
    .from("program_days")
    .select("week_number, day_of_week, title, day_type, workout_focus")
    .eq("series_id", seriesId)
    .in("week_number", weekNumbers);

  const days = (rawDays ?? []) as WeekDayRow[];
  const byKey = new Map(
    days.map((d) => [`${d.week_number}:${d.day_of_week}`, d])
  );

  return dayKeys.map((k: UpcomingDayKey) => {
    const day = byKey.get(`${k.week_number}:${k.day_of_week}`);
    return {
      date: k.date,
      day_of_week: k.day_of_week,
      isToday: k.isToday,
      title: day?.title ?? null,
      day_type: day?.day_type ?? null,
      workout_focus: day?.workout_focus ?? null,
    };
  });
}

/** Decisión pura (testeable): extrae el id de la fila de sub que concede acceso. */
export function pickAccessSubscriptionId(
  row: { id: string } | null
): string | null {
  return row?.id ?? null;
}

/**
 * Deriva la suscripción que concede acceso (ACCESS_STATES) del usuario.
 * Server-side: NO se confía en ningún subscriptionId del cliente (EDGE-5).
 */
export async function getAccessSubscriptionId(userId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("subscriptions")
    .select("id")
    .eq("profile_id", userId)
    .in("status", ACCESS_STATES)
    .maybeSingle();
  return pickAccessSubscriptionId(data as { id: string } | null);
}

/**
 * Upserts the progress log of one program day on one date.
 * Called from the auto-save API route.
 *
 * El mismo día de programa se repite en otra fecha (días 29–31 del periodo,
 * peldaño repetido), así que la fecha es parte de la identidad del registro. La
 * pone el formulario, no el reloj del guardado: una sesión que cruza el cambio
 * de día quedaría partida en dos.
 */
export async function upsertProgressLog(params: {
  userId: string;
  subscriptionId: string;
  programDayId: string;
  logDate: string; // "YYYY-MM-DD", ya validada por la ruta
  exercisesDone: Record<string, unknown>;
  generalNotes: string;
  completed: boolean;
}): Promise<{ id: string; updated_at: string } | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("progress_logs")
    .upsert(
      {
        profile_id: params.userId,
        subscription_id: params.subscriptionId,
        program_day_id: params.programDayId,
        log_date: params.logDate,
        exercises_done: params.exercisesDone as Json,
        notes: params.generalNotes,
        completed: params.completed,
      },
      { onConflict: "profile_id,program_day_id,log_date" }
    )
    .select("id, updated_at")
    .single();

  if (error) return null;
  return data;
}
