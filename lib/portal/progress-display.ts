/**
 * Plazo fijo: fracción "Mes 3 de 6" según `months_elapsed`. Rolling: peldaño y posición del
 * puntero ("Avanzado · Mes 2"), porque no tiene final.
 */

export interface ContentProgressInput {
  billingModel: string;
  durationMonths: number | null;
  /** El tiempo cobrado. Sólo lo usa la etiqueta de plazo fijo. */
  monthsElapsed: number;
  /** El nombre de la variante del puntero (`content_variant_id`), no la comprada. */
  rungName: string | null;
  contentOrdinal: number;
  contentLoops: number;
  /** El estado de la suscripción. Sólo `completed` cambia la etiqueta. */
  status?: string;
}

export interface ContentProgress {
  text: string;
  /** `null` cuando no hay final contra el que medir: no se dibuja barra. */
  percent: number | null;
}

export function contentProgressLabel(input: ContentProgressInput): ContentProgress {
  const { billingModel, durationMonths, monthsElapsed } = input;

  // Terminado se dice como tal, no "Mes 6 de 6".
  if (input.status === "completed") {
    return { text: "Programa completado", percent: 100 };
  }

  if (billingModel === "fixed_term_monthly" && durationMonths && durationMonths > 0) {
    return {
      text: `Mes ${monthsElapsed} de ${durationMonths}`,
      percent: Math.min(100, Math.round((monthsElapsed / durationMonths) * 100)),
    };
  }

  const position = `Mes ${input.contentOrdinal}`;
  return {
    text: input.rungName ? `${input.rungName} · ${position}` : position,
    percent: null,
  };
}

/** El aviso de repetición, o `null` sin vueltas. Persistente: sin explicación, repetir contenido parece un error. */
export function repeatMarker(
  contentLoops: number,
  contentOrdinal: number
): string | null {
  if (contentLoops <= 0) return null;
  return `Repitiendo Mes ${contentOrdinal}`;
}
