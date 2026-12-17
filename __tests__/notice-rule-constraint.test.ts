import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { NoticeRule } from "@/lib/supabase/types";

/**
 * Regla 7: NoticeRule está espejada en el CHECK de automated_notices.rule y automated_messages.rule.
 * `Record` y no lista: una regla nueva obliga a añadirla aquí, y entonces se exige en el CHECK.
 */
const RULES: Record<NoticeRule, true> = {
  booking_reminder: true,
  inactivity_nudge: true,
};

const MIGRATIONS_DIR = path.resolve(__dirname, "../supabase/migrations");

// Todas las migraciones en orden, sin comentarios y partidas por sentencia.
const STATEMENTS = readdirSync(MIGRATIONS_DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort()
  .flatMap((file) =>
    readFileSync(path.join(MIGRATIONS_DIR, file), "utf8").replace(/--.*$/gm, "").split(";")
  );

/** Los valores del CHECK vigente: el último que alguna migración le puso a la tabla. */
function currentCheckValues(table: string): string[] {
  const onTable = new RegExp(`\\b(?:create|alter)\\s+table\\b[^(]*\\b${table}\\b`, "i");
  const check = STATEMENTS.filter((sql) => onTable.test(sql))
    .flatMap((sql) => Array.from(sql.matchAll(/check\s*\(\s*rule\s+in\s*\(([^)]*)\)/gi), (m) => m[1]))
    .at(-1);
  return Array.from((check ?? "").matchAll(/'([^']+)'/g), (m) => m[1]);
}

describe("NoticeRule ↔ CHECK de la base", () => {
  it.each(["automated_notices", "automated_messages"])(
    "%s.rule acepta exactamente las reglas de NoticeRule",
    (table) => {
      expect(currentCheckValues(table).sort()).toEqual(Object.keys(RULES).sort());
    }
  );

  // Sin su fila de copia, `evaluateNotices` se salta la regla sin ningún error.
  it.each(Object.keys(RULES))("alguna migración siembra la copia de %s", (rule) => {
    const seeds = STATEMENTS.filter((sql) => /insert\s+into\s+(?:public\.)?automated_messages\b/i.test(sql));
    expect(seeds.some((sql) => sql.includes(`'${rule}'`))).toBe(true);
  });
});
