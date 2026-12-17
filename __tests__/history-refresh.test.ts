import { describe, it, expect, beforeEach } from "vitest";
import { refreshHistory } from "../scripts/history-db";
import { seedAnchor } from "../scripts/history-seed";

// Cliente falso: cada cadena `from(tabla)` se resuelve con los datos de su tabla
// y queda registrada con las llamadas que recibió.
type Call = { table: string; steps: [string, unknown[]][] };
let calls: Call[];
let tables: Record<string, unknown>;

const fake = {
  from(table: string) {
    const call: Call = { table, steps: [] };
    calls.push(call);
    const chain: unknown = new Proxy({}, {
      get: (_t, method: string) =>
        method === "then"
          ? (resolve: (v: unknown) => void) => {
              const upsert = call.steps.find(([m]) => m === "upsert");
              const data = upsert ? (upsert[1][0] as unknown[]).map((_, i) => ({ id: `log-${i}` })) : tables[table];
              resolve({ data, error: null });
            }
          : (...args: unknown[]) => { call.steps.push([method, args]); return chain; },
    });
    return chain;
  },
} as unknown as Parameters<typeof refreshHistory>[0];

const writes = () => calls.filter((c) => c.steps.some(([m]) => ["insert", "upsert", "update", "delete"].includes(m)));
const today = seedAnchor(new Date("2026-12-16T16:00:00Z"));

const DOWS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const days = [1, 2, 3, 4].flatMap((w) => DOWS.map((d) => ({ id: `${w}-${d}`, week_number: w, day_of_week: d })));

beforeEach(() => {
  calls = [];
  tables = {
    profiles: { id: "paulina" },
    subscriptions: {
      id: "sub", program_variant_id: "v1", months_elapsed: 2,
      current_period_start: "2026-11-21T12:00:00+00:00", current_period_end: "2026-12-21T12:00:00+00:00",
    },
    variant_series_map: { series_id: "s1" },
    program_days: days,
    program_day_blocks: days.map((d) => ({
      day_id: d.id, sort_order: 0,
      content: { exercises: [{ id: `e-${d.id}-a`, name: "A", sets: 2, reps: "10", metrics: ["reps_done"] }, { id: `e-${d.id}-b`, name: "B", sets: 2, reps: "10", metrics: ["reps_done"] }] },
    })),
  };
});

describe("refreshHistory", () => {
  it("escribe sólo en progress_logs, y sólo lo de Paulina en los días pasados de sus dos meses", async () => {
    const count = await refreshHistory(fake, today);

    expect(count).toBeGreaterThan(20);
    expect(new Set(writes().map((c) => c.table))).toEqual(new Set(["progress_logs"]));

    const [upsert, remove] = writes();
    const [rows, options] = upsert.steps[0][1] as [Record<string, string>[], unknown];
    expect(rows).toHaveLength(count);
    expect(options).toEqual({ onConflict: "profile_id,program_day_id,log_date" });
    for (const r of rows) {
      expect(r).toMatchObject({ profile_id: "paulina", subscription_id: "sub" });
      expect(r.log_date >= "2026-10-21" && r.log_date < "2026-12-16").toBe(true);
    }
    // Los dos meses tienen registros, y cada mes pide su propia serie.
    expect(rows.some((r) => r.log_date < "2026-11-21")).toBe(true);
    expect(rows.some((r) => r.log_date >= "2026-11-21")).toBe(true);
    const ordinals = calls
      .filter((c) => c.table === "variant_series_map")
      .map((c) => c.steps.find(([m, a]) => m === "eq" && a[0] === "ordinal")![1][1]);
    expect(ordinals).toEqual([1, 2]);

    // Lo anterior se quita DESPUÉS de escribir lo nuevo, y sin tocar hoy.
    expect(remove.steps.map(([m, a]) => [m, ...a])).toEqual([
      ["delete"],
      ["eq", "profile_id", "paulina"],
      ["gte", "log_date", "2026-10-21"],
      ["lt", "log_date", "2026-12-16"],
      ["not", "id", "in", `(${rows.map((_, i) => `log-${i}`).join(",")})`],
    ]);
  });

  it("no toma como repeticiones lo que un ejercicio por tiempo guardaba en reps", async () => {
    tables.program_day_blocks = days.map((d) => ({
      day_id: d.id, sort_order: 0,
      content: { exercises: [{ id: `e-${d.id}`, name: "A", sets: 1, reps: "45", work_seconds: 45, metrics: ["reps_done"] }] },
    }));

    await refreshHistory(fake, today);

    const rows = writes()[0].steps[0][1][0] as { exercises_done: Record<string, { series: { reps_done: number }[] }> }[];
    const reps = rows.flatMap((r) => Object.values(r.exercises_done).flatMap((e) => e.series.map((s) => s.reps_done)));
    expect(reps.length).toBeGreaterThan(0);
    expect(Math.max(...reps)).toBeLessThan(45);
  });

  it.each([
    ["un mes no tiene días", { program_days: [] }, /Mes 1/],
    ["un mes no está publicado", { variant_series_map: null }, /Mes 1/],
    ["Paulina no existe", { profiles: null }, /pau\.escobar@test\.aura\.mx/],
    ["Paulina no tiene suscripción vigente", { subscriptions: null }, /suscripción/],
  ])("si %s, lo dice y no cambia nada", async (_label, override, message) => {
    Object.assign(tables, override);

    await expect(refreshHistory(fake, today)).rejects.toThrow(message);
    expect(writes()).toEqual([]);
  });
});
