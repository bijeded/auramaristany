/** A dónde sigue quien terminó CuarentaMás: el peldaño de CuarentaMás Extra según su nivel. */

/** El peldaño más bajo que ofrece Extra. */
export const EXTRA_ENTRY_VARIANT_SLUG = "cuarenta-mas-extra-intermedio";

const EXTRA_SLUG_BY_LEVEL: Record<string, string> = {
  intermedio: "cuarenta-mas-extra-intermedio",
  avanzado: "cuarenta-mas-extra-avanzado",
};

/**
 * El checkout de Extra para el nivel en que terminó. Ante cualquier duda, el peldaño de entrada:
 * el nivel es una cuestión de seguridad.
 */
export function extraCheckoutSlugForLevel(level: string | null | undefined): string {
  if (!level) return EXTRA_ENTRY_VARIANT_SLUG;
  return EXTRA_SLUG_BY_LEVEL[level] ?? EXTRA_ENTRY_VARIANT_SLUG;
}
