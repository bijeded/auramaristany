import { describe, it, expect } from "vitest";
import { activePillars, hasActivity, resolveTodayScreen } from "@/lib/content/today-screen";
import type { TodayContent } from "@/lib/content/queries";
import type { PillarWithBlocks } from "@/lib/content/pillars";

const BLOCK = { id: "b", block_type: "text" as const, sort_order: 0, content: { html: "<p>x</p>" } };

const day = (blocks: TodayContent["blocks"] = [BLOCK]) => ({ blocks }) as TodayContent;
const pillar = (pillar_key: string, title = pillar_key, blocks = [BLOCK]): PillarWithBlocks => ({
  id: `id-${pillar_key}`, pillar_key, title, blocks,
});

const ALL_REVERSED = ["respiraciones", "estres_sueno", "autoconocimiento", "alimentacion"].map((k) => pillar(k));

function hrefs(screen: ReturnType<typeof resolveTodayScreen>) {
  return screen.kind === "buttons" ? screen.buttons.map((b) => b.href) : screen.kind;
}

describe("resolveTodayScreen — programas con pilares", () => {
  const resolve = (content: TodayContent | null, pillars: PillarWithBlocks[], programSlug = "cuarenta-mas") =>
    resolveTodayScreen({ programSlug, content, pillars });

  it.each(["cuarenta-mas", "cuarenta-mas-extra"])("%s: la actividad primero y luego sus dos pilares", (slug) => {
    const screen = resolve(day(), [pillar("alimentacion", "Comer con calma"), pillar("respiraciones")], slug);
    expect(screen).toEqual({
      kind: "buttons",
      buttons: [
        { href: "/portal/today/actividad", label: "Actividad física del día", isActivity: true },
        { href: "/portal/today/pilares/alimentacion", label: "Comer con calma", isActivity: false },
        { href: "/portal/today/pilares/respiraciones", label: "respiraciones", isActivity: false },
      ],
    });
  });

  it("con los cuatro pilares son cinco botones, en el orden del admin", () => {
    expect(hrefs(resolve(day(), ALL_REVERSED))).toEqual([
      "/portal/today/actividad",
      "/portal/today/pilares/alimentacion",
      "/portal/today/pilares/autoconocimiento",
      "/portal/today/pilares/estres_sueno",
      "/portal/today/pilares/respiraciones",
    ]);
  });

  it.each([
    ["sin día", null],
    ["con un día sin bloques", day([])],
  ])("%s sólo queda el pilar", (_label, content) => {
    expect(hrefs(resolve(content, [pillar("alimentacion")]))).toEqual(["/portal/today/pilares/alimentacion"]);
  });

  it("un pilar publicado pero vacío no tiene botón", () => {
    expect(hrefs(resolve(day(), [pillar("alimentacion", "Vacío", [])]))).toEqual(["/portal/today/actividad"]);
  });

  it("sin actividad ni pilares no hay nada", () => {
    expect(resolve(null, [])).toEqual({ kind: "empty" });
    expect(resolve(day([]), [pillar("alimentacion", "Vacío", [])])).toEqual({ kind: "empty" });
  });
});

describe("resolveTodayScreen — Strong & Fit", () => {
  it("con actividad enseña el entrenamiento en Hoy", () => {
    const content = day();
    expect(resolveTodayScreen({ programSlug: "strong-fit", content, pillars: [] })).toEqual({
      kind: "workout", content,
    });
  });

  it.each([null, day([])])("sin actividad no hay nada", (content) => {
    expect(resolveTodayScreen({ programSlug: "strong-fit", content, pillars: [] })).toEqual({ kind: "empty" });
  });
});

describe("activePillars", () => {
  it("una clave que no está en la lista va al final, no se pierde", () => {
    const keys = activePillars([pillar("nueva"), ...ALL_REVERSED]).map((p) => p.pillar_key);
    expect(keys).toEqual(["alimentacion", "autoconocimiento", "estres_sueno", "respiraciones", "nueva"]);
  });
});

describe("hasActivity", () => {
  it("exige al menos un bloque", () => {
    expect(hasActivity(day())).toBe(true);
    expect(hasActivity(day([]))).toBe(false);
    expect(hasActivity(null)).toBe(false);
  });
});
