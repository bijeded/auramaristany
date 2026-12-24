import "server-only";
import type { SupabaseServer } from "@/lib/supabase/server";
import { seriesAtOrdinal } from "./curriculum";

/**
 * La serie PUBLICADA en una posición del currículo, o `null`. Único control de publicación del portal, con
 * filtro explícito: ni RLS ni el `!inner` lo sustituyen (regla 12). No decide el acceso del cliente.
 */
export async function getPublishedSeriesId(
  supabase: SupabaseServer,
  { variantId, ordinal }: { variantId: string; ordinal: number }
): Promise<string | null> {
  const { data } = await supabase
    .from("variant_series_map")
    .select("series_id, ordinal, program_series!inner ( published )")
    .eq("program_variant_id", variantId)
    .eq("program_series.published", true);
  return seriesAtOrdinal(data ?? [], ordinal);
}
