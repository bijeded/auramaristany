/**
 * El currículo de una variante. La posición vive en el mapeo (`variant_series_map.ordinal`),
 * no en la serie: una misma serie puede ser Mes 1 de una variante y Mes 4 de otra.
 */

/** Una posición del currículo. `ordinal` es único por una constraint de la base, no por estas funciones. */
export interface CurriculumEntry {
  ordinal: number;
  series_id: string;
}

/** La posición más baja que cumple `matches`, o `null` si ninguna lo hace. */
function lowestOrdinal(
  entries: CurriculumEntry[],
  matches: (ordinal: number) => boolean
): number | null {
  let lowest: number | null = null;
  for (const entry of entries) {
    if (!matches(entry.ordinal)) continue;
    if (lowest === null || entry.ordinal < lowest) lowest = entry.ordinal;
  }
  return lowest;
}

/** La primera posición existente (no necesariamente 1), o `null`. */
export function firstOrdinal(entries: CurriculumEntry[]): number | null {
  return lowestOrdinal(entries, () => true);
}

/**
 * La posición existente más baja por encima de `current`, o `null` al final. No es `current + 1`:
 * borrar un mapeo deja huecos (1,2,4…), y tomarlos por el final adelantaría a la cliente de nivel.
 */
export function nextOrdinal(
  entries: CurriculumEntry[],
  current: number
): number | null {
  return lowestOrdinal(entries, (ordinal) => ordinal > current);
}

/** La serie en una posición concreta, o `null` si esa posición no existe. */
export function seriesAtOrdinal(
  entries: CurriculumEntry[],
  ordinal: number
): string | null {
  return entries.find((entry) => entry.ordinal === ordinal)?.series_id ?? null;
}
