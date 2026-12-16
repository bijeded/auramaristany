import "server-only";
import { createClient } from "@/lib/supabase/server";
import { ACCESS_STATES } from "./subscription-access";
import { seriesAtOrdinal, type CurriculumEntry } from "./curriculum";
import { resolveContentPosition } from "./ladder";
import { programHasPillars } from "./pillar-list";

export interface PillarWithBlocks {
  id: string;
  pillar_key: string;
  title: string;
  blocks: { id: string; block_type: string; sort_order: number; content: Record<string, unknown> }[];
}

/**
 * True when the user has a CuarentaMás/Extra subscription in an access-granting
 * state (ACCESS_STATES: active/trialing/past_due) — the only programs with
 * monthly pillars, and therefore with the workout on its own page.
 */
export async function hasPillarsAccess(userId: string): Promise<boolean> {
  const supabase = await createClient();

  const { data: rawSub } = await supabase
    .from("subscriptions")
    .select("program_variants!program_variant_id!inner ( programs!inner ( slug ) )")
    .eq("profile_id", userId)
    .in("status", ACCESS_STATES)
    .single();

  // keep: subscriptions JOIN program_variants!inner JOIN programs!inner — nested join not inferred.
  const sub = rawSub as { program_variants: { programs: { slug: string } } } | null;
  return !!sub && programHasPillars(sub.program_variants.programs.slug);
}

export async function getCurrentMonthPillars(userId: string): Promise<PillarWithBlocks[]> {
  const supabase = await createClient();

  const { data: rawSub } = await supabase
    .from("subscriptions")
    .select(`content_variant_id, content_ordinal, program_variant_id,
      program_variants!program_variant_id!inner ( program_id, programs!inner ( slug ) )`)
    .eq("profile_id", userId)
    .in("status", ACCESS_STATES)
    .single();

  // keep: subscriptions JOIN program_variants!inner JOIN programs!inner — nested join not inferred.
  const sub = rawSub as {
    content_variant_id: string | null;
    content_ordinal: number;
    program_variant_id: string;
    program_variants: { program_id: string; programs: { slug: string } };
  } | null;
  if (!sub) return [];
  if (!programHasPillars(sub.program_variants.programs.slug)) return [];

  // Mismo puntero que /portal/today: los pilares son del mes que ENTRENA.
  const position = resolveContentPosition(sub);
  if (!position) return [];

  // Filtro explícito por serie publicada — ver el comentario largo en
  // lib/content/queries.ts: el join `program_series!inner` lo hacía antes de
  // rebote vía RLS y se perdió al resolver por `ordinal`.
  const { data: rawMap } = await supabase
    .from("variant_series_map")
    .select("series_id, ordinal, program_series!inner ( published )")
    .eq("program_variant_id", position.variantId)
    .eq("program_series.published", true);
  // keep: variant_series_map JOIN program_series!inner — forma del join no inferida.
  const map = (rawMap ?? []) as unknown as CurriculumEntry[];
  const seriesId = seriesAtOrdinal(map, position.ordinal);
  if (!seriesId) return [];

  const { data: rawPillars } = await supabase
    .from("program_series_pillars")
    .select("id, pillar_key, title")
    .eq("series_id", seriesId)
    .eq("published", true);
  // Sin orden: lo pone la lista compartida (`activePillars`).
  // SDK types the simple select; cast to local interface (no "blocks" field yet).
  const pillars = (rawPillars as { id: string; pillar_key: string; title: string }[]) ?? [];
  if (pillars.length === 0) return [];

  const { data: rawBlocks } = await supabase
    .from("program_pillar_blocks")
    .select("id, pillar_id, block_type, sort_order, content")
    .in("pillar_id", pillars.map((p) => p.id))
    .order("sort_order");
  // SDK types the simple select; cast to local interface (content is Json in DB, Record here).
  type PillarBlock = { id: string; pillar_id: string; block_type: string; sort_order: number; content: Record<string, unknown> };
  const blocks = (rawBlocks as PillarBlock[]) ?? [];

  return pillars.map((p) => ({
    ...p,
    blocks: blocks
      .filter((b) => b.pillar_id === p.id)
      .map((b) => {
        const { pillar_id, ...rest } = b;
        void pillar_id;
        return rest;
      }),
  }));
}
