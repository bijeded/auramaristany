/**
 * Quién está a punto de quedarse sin contenido nuevo: `will_repeat` (último peldaño, va a dar la
 * vuelta) y `next_rung_empty` (el siguiente está vacío y se congelará; el urgente).
 */

/** Posiciones que le pueden quedar por delante antes de avisar. */
export const RUNWAY_THRESHOLD = 2;

export interface RunwayCandidate {
  subscriptionId: string;
  clientId: string;
  clientName: string;
  programName: string;
  /** Nombre de la variante del puntero (`content_variant_id`). */
  rungName: string;
  contentOrdinal: number;
  contentLoops: number;
  /** Ordinales publicados del peldaño actual. */
  rungOrdinals: number[];
  /** El peldaño declarado en `ladder_next_variant_id`, o `null` si es el último. */
  nextRung: { name: string; ordinalCount: number } | null;
  billingModel: string;
  durationMonths: number | null;
  monthsElapsed: number;
}

export interface RunwayRow {
  subscriptionId: string;
  clientId: string;
  clientName: string;
  programName: string;
  rungName: string;
  contentOrdinal: number;
  contentLoops: number;
  /** Posiciones que existen por encima de la suya en este peldaño. */
  remaining: number;
  kind: "next_rung_empty" | "will_repeat";
  nextRungName: string | null;
}

export function contentRunway(
  candidates: RunwayCandidate[],
  threshold: number = RUNWAY_THRESHOLD
): RunwayRow[] {
  const rows: RunwayRow[] = [];

  for (const c of candidates) {
    // Un plazo fijo termina, no se queda sin contenido. Pide `durationMonths` como `advanceLadderPosition`.
    if (c.billingModel === "fixed_term_monthly" && c.durationMonths) continue;

    // Posiciones que existen por encima, no una resta: un hueco no es contenido.
    const remaining = c.rungOrdinals.filter((o) => o > c.contentOrdinal).length;
    if (remaining > threshold) continue;

    // Sólo preocupa un peldaño siguiente declarado y vacío.
    let kind: RunwayRow["kind"];
    if (c.nextRung) {
      if (c.nextRung.ordinalCount > 0) continue;
      kind = "next_rung_empty";
    } else {
      kind = "will_repeat";
    }

    rows.push({
      subscriptionId: c.subscriptionId,
      clientId: c.clientId,
      clientName: c.clientName,
      programName: c.programName,
      rungName: c.rungName,
      contentOrdinal: c.contentOrdinal,
      contentLoops: c.contentLoops,
      remaining,
      kind,
      nextRungName: c.nextRung?.name ?? null,
    });
  }

  return rows.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "next_rung_empty" ? -1 : 1;
    if (a.remaining !== b.remaining) return a.remaining - b.remaining;
    return a.clientName.localeCompare(b.clientName, "es");
  });
}
