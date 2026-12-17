import { monthKey } from "@/lib/admin/date-helpers";

/** Parámetro de la dirección que guarda el mes que se está viendo ("YYYY-MM"). */
export const HISTORY_MONTH_PARAM = "mes";

export interface HistoryMonth<T> {
  month: string; // "YYYY-MM"
  items: T[];
  /** Los meses vecinos CON entrenamientos: los vacíos se saltan. */
  previous: string | null;
  next: string | null;
}

/**
 * El mes pedido, o el más reciente si ése no tiene entrenamientos; null sin ninguno. El mes se lee
 * del texto de `logDate` (regla 22).
 */
export function historyMonth<T extends { logDate: string }>(
  items: T[],
  requested: string | null
): HistoryMonth<T> | null {
  const months = Array.from(new Set(items.map((i) => monthKey(i.logDate)))).sort();
  if (months.length === 0) return null;

  const found = months.findIndex((m) => m === requested);
  const at = found < 0 ? months.length - 1 : found;
  const month = months[at];
  return {
    month,
    items: items.filter((i) => monthKey(i.logDate) === month),
    previous: months[at - 1] ?? null,
    next: months[at + 1] ?? null,
  };
}

/** El historial abierto en el mes de ese entrenamiento. */
export function historyMonthHref(logDate: string): string {
  return `/portal/history?${HISTORY_MONTH_PARAM}=${monthKey(logDate)}`;
}
