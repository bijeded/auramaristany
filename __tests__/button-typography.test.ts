import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buttonVariants } from "@/components/ui/button";

/**
 * Sólo fija que la tipografía siga en la base de `buttonVariants`. No prueba que se renderice en
 * Oswald: jsdom no resuelve fuentes; eso se verifica a ojo a ~375px.
 */
describe("tipografía base del botón", () => {
  it("la base declara el peso, para que ningún llamado tenga que repetirlo", () => {
    expect(buttonVariants()).toContain("font-medium");
  });

  it("todas las variantes la heredan de la base", () => {
    for (const variant of ["default", "destructive", "outline", "secondary", "ghost", "link"] as const) {
      expect(buttonVariants({ variant })).toContain("font-head");
    }
  });
});

/**
 * La regla `button` de globals.css cubre los <button> planos. Aserción sobre el texto del archivo,
 * como middleware-matcher.test.ts: jsdom no maqueta.
 */
describe("regla base de globals.css", () => {
  const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

  it("declara la fuente de titulares para todo <button>", () => {
    expect(css).toMatch(/button\s*\{[^}]*font-family:\s*var\(--font-head\)/);
  });

  it("usa el token, no la pila literal", () => {
    const rule = css.match(/\nbutton\s*\{[^}]*\}/)?.[0] ?? "";
    expect(rule).not.toMatch(/Oswald/);
  });
});
