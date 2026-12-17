/**
 * Dónde está una cliente en el contenido y a dónde avanza al pagar un mes. La posición es estado
 * guardado (`content_variant_id`, `content_ordinal`, `content_loops`), no un conteo: el catálogo
 * de Avanzado crece, y una posición calculada se reordenaría sola.
 */

import {
  firstOrdinal,
  nextOrdinal,
  type CurriculumEntry,
} from "@/lib/content/curriculum";

/** Dónde está una cliente: en qué peldaño, en qué posición y cuántas vueltas lleva. */
export interface LadderPosition {
  /** El peldaño actual — `subscriptions.content_variant_id`. */
  variantId: string;
  /** La posición dentro de ese peldaño — `subscriptions.content_ordinal`. */
  ordinal: number;
  /** Vueltas completadas en el último peldaño — `subscriptions.content_loops`. */
  loops: number;
}

/** El peldaño siguiente declarado por la variante, con su currículo. */
export interface NextRung {
  variantId: string;
  entries: CurriculumEntry[];
}

export interface AdvanceInput {
  position: LadderPosition;
  /** Leídas al avanzar, nunca un conteo guardado. */
  currentRung: CurriculumEntry[];
  /** El peldaño que declara `ladder_next_variant_id`, o `null` si es el último. */
  nextRung: NextRung | null;
  billingModel: "fixed_term_monthly" | "rolling_monthly";
  durationMonths: number | null;
  /**
   * ⚠ El `months_elapsed` guardado ANTES de contar esta factura. Ya incrementado, una CuarentaMás
   * de 6 meses se congelaría en la posición 5 y nunca vería su último mes.
   */
  monthsElapsed: number;
}

/**
 * La posición tras cobrar un mes. El plazo fijo se evalúa antes que la vuelta: CuarentaMás no
 * declara peldaño siguiente y, sin esa guarda, repetiría el programa mientras se le cobra.
 */
export function advanceLadderPosition(input: AdvanceInput): LadderPosition {
  const { position, currentRung, nextRung } = input;

  // 1. Plazo fijo cumplido: se congela.
  if (hasCompletedFixedTerm(input)) return position;

  // 2. La siguiente posición existente del peldaño.
  const within = nextOrdinal(currentRung, position.ordinal);
  if (within !== null) return { ...position, ordinal: within };

  // 3. La primera posición existente del peldaño siguiente.
  const nextRungStart = nextRung ? firstOrdinal(nextRung.entries) : null;
  if (nextRung && nextRungStart !== null) {
    return { ...position, variantId: nextRung.variantId, ordinal: nextRungStart };
  }

  // 3b. Peldaño siguiente aún sin series: se congela, no da la vuelta, y entra en cuanto haya contenido.
  if (nextRung) return position;

  // 4. Último peldaño: vuelta al principio; si está vacío, se congela.
  const wrapTo = firstOrdinal(currentRung);
  if (wrapTo === null) return position;

  return { ...position, ordinal: wrapTo, loops: position.loops + 1 };
}

/**
 * Peldaño y posición del contenido de una suscripción. Sin puntero cae a la variante comprada,
 * con aviso en consola: algo no inicializó la suscripción.
 */
export function resolveContentPosition(sub: {
  content_variant_id: string | null;
  content_ordinal: number;
  program_variant_id: string | null;
}): { variantId: string; ordinal: number } | null {
  if (!sub.content_variant_id) {
    if (!sub.program_variant_id) return null;
    console.error(
      "[ladder] suscripción sin content_variant_id; se cae a program_variant_id"
    );
    return { variantId: sub.program_variant_id, ordinal: sub.content_ordinal };
  }
  return { variantId: sub.content_variant_id, ordinal: sub.content_ordinal };
}

/** Un programa de plazo fijo que ya cumplió los meses que dura. */
function hasCompletedFixedTerm(input: AdvanceInput): boolean {
  return (
    input.billingModel === "fixed_term_monthly" &&
    input.durationMonths !== null &&
    input.monthsElapsed >= input.durationMonths
  );
}
