import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Un mes sin publicar no se ve en Hoy, la Semana ni los pilares (regla 12).

type Row = Record<string, unknown>;
const { tables } = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }));

const at = (row: Row, path: string) =>
  path.split(".").reduce<unknown>((value, key) => (value as Row | undefined)?.[key], row);

/** Cliente falso que filtra de verdad, también por columnas de una tabla embebida. */
function fakeClient() {
  return {
    from: (table: string) => {
      let rows = tables[table] ?? [];
      const keep = (test: (row: Row) => boolean) => {
        rows = rows.filter(test);
        return query;
      };
      const one = async () => ({ data: rows[0] ?? null, error: null });
      const query = {
        select: () => query,
        order: () => query,
        eq: (column: string, value: unknown) => keep((r) => at(r, column) === value),
        in: (column: string, values: unknown[]) => keep((r) => values.includes(at(r, column))),
        single: one,
        maybeSingle: one,
        then: (resolve: (r: unknown) => unknown) => resolve({ data: rows, error: null }),
      };
      return query;
    },
  };
}
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fakeClient() }));

import { getContentMonth, getTodayContent, getWeekCalendar } from "@/lib/content/queries";
import { getCurrentMonthPillars } from "@/lib/content/pillars";

function given(published: boolean) {
  Object.assign(tables, {
    subscriptions: [{
      id: "sub", profile_id: "u1", status: "active", months_elapsed: 1,
      content_variant_id: "v1", content_ordinal: 1, content_loops: 0, program_variant_id: "v1",
      cancel_at_period_end: false, completed_at: null,
      current_period_start: "2026-12-01T18:00:00Z", current_period_end: "2027-01-01T18:00:00Z",
      program_variants: {
        program_id: "p1",
        programs: { slug: "cuarenta-mas", billing_model: "fixed_term", duration_months: 6 },
      },
    }],
    program_variants: [{ id: "v1", name: "Principiante" }],
    variant_series_map: [
      { program_variant_id: "v1", series_id: "s1", ordinal: 1, program_series: { published } },
      { program_variant_id: "v1", series_id: "s2", ordinal: 2, program_series: { published: true } },
      { program_variant_id: "v2", series_id: "s3", ordinal: 1, program_series: { published: true } },
    ],
    program_days: ["s1", "s2", "s3"].map((series_id) => ({
      id: `day-${series_id}`, series_id, week_number: 1, day_of_week: "miercoles", title: "Pierna", published: true,
    })),
    program_day_blocks: [],
    progress_logs: [],
    program_series_pillars: ["s1", "s2", "s3"].map((series_id) => ({
      id: `pillar-${series_id}`, series_id, pillar_key: "alimentacion", title: "Come con calma", published: true,
    })),
    program_pillar_blocks: [],
  });
}

beforeEach(() => {
  vi.stubEnv("DEV_DATE", "");
  vi.useFakeTimers({ now: new Date("2026-12-02T18:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("el mes publicado de la cliente", () => {
  it("publicado, es el de su variante y su posición", async () => {
    given(true);

    expect((await getContentMonth("u1"))?.seriesId).toBe("s1");
    expect((await getTodayContent("u1"))?.day.id).toBe("day-s1");
    const week = await getWeekCalendar("u1");
    expect(week?.rows.map((d) => d.title)).toContain("Pierna");
    expect(week?.note).toBeNull();
    expect((await getCurrentMonthPillars("u1")).map((p) => p.id)).toEqual(["pillar-s1"]);
  });

  it("a tres días de renovar, la semana trae tres días y dice por qué", async () => {
    given(true);
    vi.setSystemTime(new Date("2026-12-29T18:00:00Z"));

    const week = await getWeekCalendar("u1");

    expect(week?.rows).toHaveLength(3);
    expect(week?.note).toBe("Tu próxima semana se activa con tu renovación.");
  });

  it("sin publicar, no se ve en ninguna pantalla", async () => {
    given(false);

    expect(await getContentMonth("u1")).toBeNull();
    expect(await getTodayContent("u1")).toBeNull();
    expect(await getWeekCalendar("u1")).toBeNull();
    expect(await getCurrentMonthPillars("u1")).toEqual([]);
  });
});
