import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  getCurrentDayKey,
  getUpcomingDayKeys,
} from "./access";
import type { BlockType } from "./block-types";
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
  block_type: BlockType;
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

// Raw types for joined selects (types.ts has no Relationships).
interface SubRow {
  id: string;
  // Sólo para la etiqueta de plazo fijo ("Mes 3 de 6"). El contenido se direcciona con el puntero.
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
 * The client's content month. Null without an access-granting subscription or a published series
 * at their position. `cache()`: Hoy lo pide dos veces por petición.
 */
export const getContentMonth = cache(async function getContentMonth(
  userId: string
): Promise<ContentMonth | null> {
  const supabase = await createClient();
  const today = serverToday();

  // 1. Suscripción con acceso.
  // ⚠ `program_variants!program_variant_id` es necesario: hay dos FKs a `program_variants`, y sin la
  // pista PostgREST devuelve un error en vez de filas (regla 9).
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

  // keep: subscriptions JOIN program_variants!inner JOIN programs!inner — nested join shape not inferred.
  const sub = rawSub as SubRow | null;
  if (!sub || !sub.current_period_start) return null;

  const programSlug = sub.program_variants.programs.slug;
  // El contenido sale del puntero, no de `months_elapsed`: puede entrenar otro peldaño que el comprado.
  const position = resolveContentPosition(sub);
  if (!position) return null;
  const dayKey = getCurrentDayKey(sub.current_period_start, today);

  const [{ data: rawVariantSeries }, { data: rawRung }] = await Promise.all([
    // 2. La serie PUBLICADA en esa posición del currículo de esta variante. Filtro explícito: no se
    // confía en RLS para una regla de negocio (regla 12).
    supabase
      .from("variant_series_map")
      .select("series_id, ordinal, program_series!inner ( published )")
      .eq("program_variant_id", position.variantId)
      .eq("program_series.published", true),
    // 2b. El peldaño que entrena, para la etiqueta; el join de arriba cuelga de lo comprado.
    supabase
      .from("program_variants")
      .select("name")
      .eq("id", position.variantId)
      .maybeSingle(),
  ]);

  // keep: variant_series_map JOIN program_series!inner — forma del join no inferida.
  const variantSeries = (rawVariantSeries ?? []) as unknown as VariantSeriesRow[];
  const seriesId = seriesAtOrdinal(variantSeries, position.ordinal);

  if (!seriesId) return null;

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

/** Today's workout and its log. Null without a content month or a published program_day today. */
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

  const day = rawDay as DayRow | null;
  if (!day) return null; // no day, or not yet published

  // 2. Its blocks ordered by sort_order, and any existing progress log for today
  const [{ data: rawBlocks }, { data: rawLog }] = await Promise.all([
    supabase
      .from("program_day_blocks")
      .select("id, block_type, sort_order, content")
      .eq("day_id", day.id)
      .order("sort_order"),
    supabase
      .from("progress_logs")
      .select("id, completed, exercises_done, general_notes:notes, updated_at")
      .eq("profile_id", userId)
      .eq("program_day_id", day.id)
      .eq("log_date", today)
      .maybeSingle(),
  ]);

  const blocks = rawBlocks as BlockRow[] | null;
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

// Calendario "Semana"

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
 * Filas del calendario de 7 días (/portal/semana), recortado al periodo. Sólo títulos: los días
 * futuros no son navegables. No filtra `program_days.published`: el calendario muestra días sin publicar.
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
  // El mismo filtro de serie publicada: aquí es el único control de publicación.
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

export function pickAccessSubscriptionId(
  row: { id: string } | null
): string | null {
  return row?.id ?? null;
}

/** La suscripción con acceso del usuario. Nunca un id enviado por el cliente. */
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
 * Guarda el registro de un día de programa en una fecha. La fecha es parte de la identidad (el
 * mismo día se repite en otra fecha) y la pone el formulario, no el reloj: una sesión que cruza
 * la medianoche no se parte en dos.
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
