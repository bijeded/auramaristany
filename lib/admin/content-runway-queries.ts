import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin/auth";
import { ACCESS_STATES } from "@/lib/content/subscription-access";
import {
  contentRunway,
  RUNWAY_THRESHOLD,
  type RunwayCandidate,
  type RunwayRow,
} from "@/lib/admin/content-runway";

type RawSub = {
  id: string;
  profile_id: string;
  months_elapsed: number;
  content_variant_id: string | null;
  content_ordinal: number;
  content_loops: number;
  program_variant_id: string;
  profiles: { full_name: string } | null;
  program_variants: {
    programs: { name: string; billing_model: string; duration_months: number | null } | null;
  } | null;
};

type VariantRow = {
  id: string;
  name: string;
  ladder_next_variant_id: string | null;
};

type MapRow = { program_variant_id: string; ordinal: number };

/**
 * Las clientes a punto de quedarse sin contenido nuevo. Tres lecturas completas cruzadas en
 * memoria: el catálogo son decenas de filas, y lo contrario sería N+1.
 */
export async function getContentRunway(
  threshold: number = RUNWAY_THRESHOLD
): Promise<RunwayRow[]> {
  const auth = await requireAdmin();
  if (!auth.ok) throw new Error(auth.error);
  const supabase = await createClient();

  const [{ data: rawSubs }, { data: rawVariants }, { data: rawMap }] = await Promise.all([
    supabase
      .from("subscriptions")
      .select(
        "id, profile_id, months_elapsed, content_variant_id, content_ordinal, content_loops, program_variant_id, profiles(full_name), program_variants!program_variant_id(programs(name, billing_model, duration_months))"
      )
      .in("status", ACCESS_STATES),
    supabase.from("program_variants").select("id, name, ladder_next_variant_id"),
    // Sólo series publicadas. ⚠ Diverge de `readCurriculum`, que no filtra: con un peldaño siguiente de
    // borradores, la cliente cruza y encuentra el día vacío. Por eso el aviso habla de series publicadas.
    supabase
      .from("variant_series_map")
      .select("program_variant_id, ordinal, program_series!inner ( published )")
      .eq("program_series.published", true),
  ]);

  // keep: subscriptions JOIN profiles + program_variants JOIN programs — join anidado no inferido.
  const subs = (rawSubs ?? []) as unknown as RawSub[];
  if (subs.length === 0) return [];

  const variants = new Map(
    ((rawVariants ?? []) as VariantRow[]).map((v) => [v.id, v])
  );

  // keep: variant_series_map JOIN program_series!inner — forma del join no inferida.
  const ordinalsByVariant = new Map<string, number[]>();
  for (const row of (rawMap ?? []) as unknown as MapRow[]) {
    const list = ordinalsByVariant.get(row.program_variant_id) ?? [];
    list.push(row.ordinal);
    ordinalsByVariant.set(row.program_variant_id, list);
  }

  const candidates: RunwayCandidate[] = [];
  for (const s of subs) {
    // Sin puntero no hay peldaño que evaluar.
    const rungId = s.content_variant_id ?? s.program_variant_id;
    const rung = variants.get(rungId);
    const program = s.program_variants?.programs;
    if (!rung || !program) continue;

    const nextId = rung.ladder_next_variant_id;
    const next = nextId ? variants.get(nextId) : null;

    candidates.push({
      subscriptionId: s.id,
      clientId: s.profile_id,
      clientName: s.profiles?.full_name ?? "—",
      programName: program.name,
      rungName: rung.name,
      contentOrdinal: s.content_ordinal,
      contentLoops: s.content_loops,
      rungOrdinals: ordinalsByVariant.get(rungId) ?? [],
      nextRung: next
        ? { name: next.name, ordinalCount: (ordinalsByVariant.get(next.id) ?? []).length }
        : null,
      billingModel: program.billing_model,
      durationMonths: program.duration_months,
      monthsElapsed: s.months_elapsed,
    });
  }

  return contentRunway(candidates, threshold);
}
