// Los pilares del mes, en orden, y qué programas los llevan. Lo comparten admin y portal.

/** Las claves del CHECK de `program_series_pillars.pillar_key`. Esta lista fija el orden: nada escribe `sort_order`. */
export const PILLARS = [
  { key: "alimentacion", name: "Alimentación con intención" },
  { key: "autoconocimiento", name: "Autoconocimiento" },
  { key: "estres_sueno", name: "Manejo de estrés, descanso y sueño" },
  { key: "respiraciones", name: "Respiraciones y suelo pélvico" },
] as const;

const PROGRAMS_WITH_PILLARS = new Set(["cuarenta-mas", "cuarenta-mas-extra"]);

export function programHasPillars(programSlug: string): boolean {
  return PROGRAMS_WITH_PILLARS.has(programSlug);
}
