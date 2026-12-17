import { describe, it, expect } from "vitest";
import { extraCheckoutSlugForLevel, EXTRA_ENTRY_VARIANT_SLUG } from "@/lib/portal/graduation";

// Extra sólo tiene dos peldaños: intermedio y avanzado.
describe("extraCheckoutSlugForLevel", () => {
  it("quien terminó en avanzado sigue en Extra Avanzado", () => {
    expect(extraCheckoutSlugForLevel("avanzado")).toBe("cuarenta-mas-extra-avanzado");
  });

  it("quien terminó en intermedio sigue en Extra Intermedio", () => {
    expect(extraCheckoutSlugForLevel("intermedio")).toBe("cuarenta-mas-extra-intermedio");
  });

  // Principiante entra por el peldaño más bajo: el nivel es una cuestión de seguridad.
  it("quien terminó en principiante entra por el peldaño más bajo de Extra", () => {
    expect(extraCheckoutSlugForLevel("principiante")).toBe("cuarenta-mas-extra-intermedio");
  });

  it("sin nivel conocido cae al peldaño de entrada, nunca al avanzado", () => {
    expect(extraCheckoutSlugForLevel(null)).toBe(EXTRA_ENTRY_VARIANT_SLUG);
    expect(extraCheckoutSlugForLevel("")).toBe(EXTRA_ENTRY_VARIANT_SLUG);
    expect(extraCheckoutSlugForLevel("nivel-que-no-existe")).toBe(EXTRA_ENTRY_VARIANT_SLUG);
    expect(EXTRA_ENTRY_VARIANT_SLUG).toBe("cuarenta-mas-extra-intermedio");
  });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// El CTA cuelga de dos slugs literales; un rename en el seed los rompería con todo en verde.
describe("los slugs del CTA existen en el catálogo sembrado", () => {
  // Vitest corre con la raíz del proyecto como cwd.
  const seed = readFileSync(
    resolve(process.cwd(), "supabase/migrations/002_seed_programs_variants.sql"),
    "utf8"
  );

  it.each(["cuarenta-mas-extra-intermedio", "cuarenta-mas-extra-avanzado"])(
    "%s está sembrado",
    (slug) => {
      expect(seed).toContain(slug);
    }
  );
});
