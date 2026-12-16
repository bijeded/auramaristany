// Los pilares del mes: cuáles existen, en qué orden y qué programas los llevan.
// Lo comparten el admin y el portal.

/**
 * Las claves son las del CHECK de `program_series_pillars.pillar_key`
 * (migración 004). El orden de esta lista es EL orden de los pilares: la columna
 * `sort_order` existe, pero nada la escribe.
 */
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
