import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// Next 16 entrega `params` y `searchParams` como promesas. Leídos a la antigua
// valen `undefined` sin ningún error, y el build sólo lo detecta en las rutas
// de API, no en las páginas. Este test es lo que lo detecta en ambas.

const ROOT = process.cwd();
const FILES = ["page.tsx", "layout.tsx", "route.ts"];

function findFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return findFiles(full);
    return FILES.includes(name) ? [relative(ROOT, full)] : [];
  });
}

/** Una anotación `params: X` / `searchParams?: X` donde X no es `Promise<…>`. */
const SYNC_REQUEST_DATA = /\b(?:params|searchParams)\??\s*:(?!\s*Promise\s*<)/;

describe("datos de la petición asíncronos", () => {
  const files = findFiles(join(ROOT, "app"));

  it("encuentra páginas, layouts y rutas", () => {
    for (const name of FILES) {
      expect(files.some((f) => f.endsWith(name))).toBe(true);
    }
  });

  it("params y searchParams siempre se tipan como Promise", () => {
    const sync = files.filter((f) => SYNC_REQUEST_DATA.test(readFileSync(join(ROOT, f), "utf8")));
    expect(sync).toEqual([]);
  });
});
