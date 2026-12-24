"use server";

import { revalidatePath } from "next/cache";
import { dayLabel } from "@/lib/content/access";
import { requireAdmin, type SupabaseServer } from "./auth";
import { validateDayInput, blocksError } from "./content-validation";
import { sanitizeRichText } from "./sanitize-html";
import { logAndGeneric } from "./errors";
import type { Json } from "@/lib/supabase/types";

const FOREIGN_KEY_VIOLATION = "23503";

export interface SaveDayInput {
  id?: string;
  seriesId: string;
  weekNumber: number;
  dayOfWeek: string;
  title: string;
  workoutFocus: string | null;
  dayType: "workout" | "rest" | "cardio";
  durationMinutes: number | null;
  published: boolean;
}

export async function saveDay(data: SaveDayInput): Promise<{ dayId: string; error?: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) return { dayId: data.id ?? "", error: auth.error };
  const supabase = auth.supabase;
  const valid = validateDayInput({
    title: data.title, weekNumber: data.weekNumber, dayType: data.dayType,
    durationMinutes: data.durationMinutes, workoutFocus: data.workoutFocus,
  });
  if (!valid.ok) return { dayId: data.id ?? "", error: valid.error };
  const row = {
    series_id: data.seriesId,
    week_number: data.weekNumber,
    day_of_week: data.dayOfWeek,
    title: data.title,
    workout_focus: data.workoutFocus,
    day_type: data.dayType,
    duration_minutes: data.durationMinutes,
    published: data.published,
  };

  if (data.id) {
    const { data: updated, error } = await supabase
      .from("program_days").update(row).eq("id", data.id).select("id").single();
    if (error) return { dayId: data.id, error: logAndGeneric("saveDay.update", error) };
    return { dayId: updated!.id };
  }

  const { data: inserted, error } = await supabase
    .from("program_days").insert(row).select("id").single();
  if (error) return { dayId: "", error: logAndGeneric("saveDay.insert", error) };
  return { dayId: inserted.id };
}

type BlockRow = { block_type: string; sort_order: number; content: Json };

/** Reemplaza los bloques de un día en una transacción (migración 021): si falla, el día conserva los que tenía. */
function replaceDayBlocks(supabase: SupabaseServer, dayId: string, rows: BlockRow[]) {
  // keep: rpc tipado en el CLIENTE, no en el método (regla 10).
  const client = supabase as unknown as {
    rpc: (fn: string, args: { p_day_id: string; p_blocks: BlockRow[] }) => Promise<{ error: { message: string } | null }>;
  };
  return client.rpc("save_day_blocks", { p_day_id: dayId, p_blocks: rows });
}

export interface SaveBlockInput {
  block_type: string;
  content: Record<string, unknown>;
}

export async function saveBlocks(dayId: string, blocks: SaveBlockInput[]): Promise<{ error?: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) return { error: auth.error };
  const supabase = auth.supabase;

  const invalid = blocksError(blocks);
  if (invalid) return { error: invalid };

  const rows = blocks.map((b, i) => ({
    block_type: b.block_type,
    sort_order: i,
    content: (
      b.block_type === "text" && typeof (b.content as { html?: unknown }).html === "string"
        ? { ...b.content, html: sanitizeRichText((b.content as { html: string }).html) }
        : b.content
    ) as Json,
  }));

  const { error } = await replaceDayBlocks(supabase, dayId, rows);
  if (error) return { error: logAndGeneric("saveBlocks", error) };

  revalidatePath("/portal/today");
  revalidatePath("/portal/today/actividad");
  return {};
}

/** Los bloques cascadean con el día; `progress_logs` no, así que Postgres rechaza borrar un día con registros. */
export async function deleteDay(dayId: string): Promise<{ error?: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) return { error: auth.error };
  const { error } = await auth.supabase.from("program_days").delete().eq("id", dayId);
  if (error?.code === FOREIGN_KEY_VIOLATION) {
    return { error: "Este día ya tiene registros de clientes, así que no se puede eliminar. Puedes editarlo." };
  }
  if (error) return { error: logAndGeneric("deleteDay", error) };
  revalidatePath("/admin/content");
  return {};
}

/** Los ids de `dayIds` que algún cliente ya registró. */
async function daysWithRecords(
  supabase: SupabaseServer,
  dayIds: string[]
): Promise<{ ids: Set<string>; error?: string }> {
  // Un registro por día: en una sola lectura, el tope de 1000 filas de PostgREST podría ocultar un día.
  const reads = await Promise.all(dayIds.map((id) =>
    supabase.from("progress_logs").select("program_day_id").eq("program_day_id", id).limit(1)
  ));
  const error = reads.find((r) => r.error)?.error;
  if (error) return { ids: new Set(), error: logAndGeneric("daysWithRecords", error) };
  return { ids: new Set(dayIds.filter((_, i) => reads[i].data?.length)) };
}

/** `occupied`: el destino ya tiene contenido y falta confirmar que se sobrescribe. */
export interface CloneResult {
  error?: string;
  occupied?: boolean;
}

export async function cloneDay(
  sourceDayId: string,
  target: { seriesId: string; weekNumber: number; dayOfWeek: string },
  overwrite: boolean
): Promise<CloneResult & { dayId?: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) return { error: auth.error };
  const supabase = auth.supabase;

  const [source, sourceBlocks, destination] = await Promise.all([
    supabase.from("program_days")
      .select("workout_focus, title, description, day_type, duration_minutes, published")
      .eq("id", sourceDayId).maybeSingle(),
    supabase.from("program_day_blocks")
      .select("block_type, sort_order, content").eq("day_id", sourceDayId).order("sort_order"),
    supabase.from("program_days")
      .select("id").eq("series_id", target.seriesId)
      .eq("week_number", target.weekNumber).eq("day_of_week", target.dayOfWeek).maybeSingle(),
  ]);
  const readError = source.error ?? sourceBlocks.error ?? destination.error;
  if (readError) return { error: logAndGeneric("cloneDay.read", readError) };
  if (!source.data) return { error: "Día origen no encontrado" };

  const details = source.data;
  const blocks = sourceBlocks.data ?? [];

  if (destination.data) {
    if (!overwrite) return { error: "La celda destino ya tiene un día", occupied: true };
    const dayId = destination.data.id;

    const records = await daysWithRecords(supabase, [dayId]);
    if (records.error) return { error: records.error };
    if (records.ids.has(dayId)) {
      return { error: "El día destino ya tiene registros de clientes, así que no se puede sobrescribir. Puedes editarlo." };
    }

    // En su sitio, no borrar e insertar: un fallo a medias perdería el día destino.
    const { error: blocksError } = await replaceDayBlocks(supabase, dayId, blocks);
    if (blocksError) return { error: logAndGeneric("cloneDay.blocks", blocksError) };
    const { error } = await supabase.from("program_days").update(details).eq("id", dayId);
    if (error) return { error: logAndGeneric("cloneDay.update", error) };
    revalidatePath("/admin/content");
    return { dayId };
  }

  const { data: newDay, error } = await supabase.from("program_days").insert({
    ...details,
    series_id: target.seriesId,
    week_number: target.weekNumber,
    day_of_week: target.dayOfWeek,
  }).select("id").single();
  if (error) return { error: logAndGeneric("cloneDay.insert", error) };

  const { error: newBlocksError } = await replaceDayBlocks(supabase, newDay.id, blocks);
  if (newBlocksError) {
    // Un día sin sus bloques se vería vacío en el portal: se retira.
    const { error: undoError } = await supabase.from("program_days").delete().eq("id", newDay.id);
    if (undoError) logAndGeneric("cloneDay.undo", undoError);
    return { error: logAndGeneric("cloneDay.blocks", newBlocksError) };
  }
  revalidatePath("/admin/content");
  return { dayId: newDay.id };
}

export async function cloneWeek(
  seriesId: string, sourceWeek: number, targetWeek: number, overwrite: boolean
): Promise<CloneResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { error: auth.error };
  const supabase = auth.supabase;

  const { data, error } = await supabase.from("program_days")
    .select("id, week_number, day_of_week").eq("series_id", seriesId).in("week_number", [sourceWeek, targetWeek]);
  if (error) return { error: logAndGeneric("cloneWeek.read", error) };
  const days = data.filter((d) => d.week_number === sourceWeek);
  if (days.length === 0) return { error: "La semana origen no tiene días" };

  // Se revisa toda la semana antes de escribir, para no dejarla copiada a medias.
  const sourceDows = new Set(days.map((d) => d.day_of_week));
  const replaced = data.filter((d) => d.week_number === targetWeek && sourceDows.has(d.day_of_week));
  if (replaced.length > 0) {
    if (!overwrite) return { error: "La semana destino ya tiene días", occupied: true };
    const records = await daysWithRecords(supabase, replaced.map((d) => d.id));
    if (records.error) return { error: records.error };
    const logged = replaced.filter((d) => records.ids.has(d.id)).map((d) => dayLabel(d.day_of_week).toLowerCase());
    if (logged.length > 0) {
      return { error: `La semana destino ya tiene registros de clientes (${logged.join(", ")}). No se copió nada.` };
    }
  }

  for (const d of days) {
    const res = await cloneDay(d.id, { seriesId, weekNumber: targetWeek, dayOfWeek: d.day_of_week }, overwrite);
    if (res.error) return { error: res.error };
  }
  return {};
}
