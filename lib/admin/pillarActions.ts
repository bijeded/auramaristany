"use server";
import { revalidatePath } from "next/cache";
import { callFunction } from "@/lib/supabase/call-function";
import { requireAdmin } from "./auth";
import { toBlockRows, type SaveBlockInput } from "./block-rows";
import { blocksError, validatePillarInput } from "./content-validation";
import { logAndGeneric } from "./errors";

export async function savePillar(data: {
  seriesId: string; pillarKey: string; title: string; published: boolean;
}): Promise<{ pillarId: string; error?: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) return { pillarId: "", error: auth.error };
  const valid = validatePillarInput({ title: data.title });
  if (!valid.ok) return { pillarId: "", error: valid.error };
  const supabase = auth.supabase;
  const { data: row, error } = await supabase
    .from("program_series_pillars")
    .upsert(
      { series_id: data.seriesId, pillar_key: data.pillarKey, title: data.title, published: data.published },
      { onConflict: "series_id,pillar_key" }
    )
    .select("id").single();
  if (error) return { pillarId: "", error: logAndGeneric("savePillar", error) };
  return { pillarId: row.id };
}

export async function savePillarBlocks(pillarId: string, blocks: SaveBlockInput[]): Promise<{ error?: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) return { error: auth.error };
  const supabase = auth.supabase;
  const invalid = blocksError(blocks);
  if (invalid) return { error: invalid };
  // Borrar e insertar en una llamada (migración 021), como `saveBlocks`.
  const { error } = await callFunction(supabase, "save_pillar_blocks", {
    p_pillar_id: pillarId,
    p_blocks: toBlockRows(blocks),
  });
  if (error) return { error: logAndGeneric("savePillarBlocks", error) };
  revalidatePath("/portal/today");
  revalidatePath("/portal/today/pilares/[pillarKey]", "page");
  return {};
}
