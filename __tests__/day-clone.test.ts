import { describe, it, expect, vi, beforeEach } from "vitest";

type Row = Record<string, unknown>;

const { db } = vi.hoisted(() => ({
  db: {
    rows: {} as Record<string, Record<string, unknown>[]>,
    /** Llamadas que fallan: "tabla.operación" o "rpc.función". */
    fail: new Set<string>(),
    nextId: 1,
  },
}));

const DB_ERROR = { code: "XX000", message: "connection lost: internal detail" };

// Base falsa con las FKs de la migración 001: program_day_blocks cascadea, progress_logs no.
const supabase = {
  // `function` y no arrow: el rpc real lee `this` (regla 10).
  rpc: async function (this: unknown, fn: string, args: { p_day_id: string; p_blocks: Row[] }) {
    if (this !== supabase) throw new Error("rpc called without its receiver");
    if (db.fail.has(`rpc.${fn}`)) return { data: null, error: DB_ERROR };
    db.rows.program_day_blocks = [
      ...db.rows.program_day_blocks.filter((b) => b.day_id !== args.p_day_id),
      ...args.p_blocks.map((b) => ({ ...b, day_id: args.p_day_id })),
    ];
    return { data: null, error: null };
  },
  from(table: string) {
    let op = "select";
    let payload: Row | Row[] = {};
    let columns: string[] = [];
    let max = 1000; // PostgREST corta ahí cada respuesta.
    const filters: ((r: Row) => boolean)[] = [];

    const run = (): { data: Row[] | null; error: { code: string; message: string } | null } => {
      if (db.fail.has(`${table}.${op}`)) return { data: null, error: DB_ERROR };
      const hits = db.rows[table].filter((r) => filters.every((f) => f(r)));
      if (op === "insert") {
        const added = [payload].flat().map((r) => ({ id: `new-${db.nextId++}`, ...r }));
        db.rows[table].push(...added);
        return { data: added, error: null };
      }
      if (op === "update") hits.forEach((r) => Object.assign(r, payload));
      if (op === "delete") {
        const ids = hits.map((r) => r.id);
        if (table === "program_days") {
          if (db.rows.progress_logs.some((l) => ids.includes(l.program_day_id))) {
            return { data: null, error: { code: "23503", message: "violates foreign key constraint" } };
          }
          db.rows.program_day_blocks = db.rows.program_day_blocks.filter((b) => !ids.includes(b.day_id));
        }
        db.rows[table] = db.rows[table].filter((r) => !hits.includes(r));
      }
      const picked = hits.map((r) => Object.fromEntries(Object.entries(r).filter(([c]) => columns.includes(c))));
      return { data: picked.slice(0, max), error: null };
    };

    const one = async () => {
      const { data, error } = run();
      return { data: data?.[0] ?? null, error };
    };
    const builder = {
      select: (list = "") => { columns = list.split(",").map((c) => c.trim()); return builder; },
      insert: (p: Row | Row[]) => { op = "insert"; payload = p; return builder; },
      update: (p: Row) => { op = "update"; payload = p; return builder; },
      delete: () => { op = "delete"; return builder; },
      eq: (c: string, v: unknown) => { filters.push((r) => r[c] === v); return builder; },
      in: (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[c])); return builder; },
      order: () => builder,
      limit: (n: number) => { max = n; return builder; },
      single: one,
      maybeSingle: one,
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(run()).then(resolve),
    };
    return builder;
  },
};

vi.mock("@/lib/admin/auth", () => ({
  requireAdmin: vi.fn(async () => ({ ok: true, supabase, user: { id: "admin1" } })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { deleteDay, cloneDay, cloneWeek } from "@/lib/admin/dayActions";

const day = (id: string, week: number, dow: string, title: string): Row => ({
  id, series_id: "s1", week_number: week, day_of_week: dow, title,
  workout_focus: "fuerza", description: null, day_type: "workout", duration_minutes: 30, published: true,
});
const block = (dayId: string, text: string, sort_order = 0): Row => ({
  id: `b-${dayId}-${sort_order}`, day_id: dayId, block_type: "text", sort_order, content: { html: text },
});
const log = (dayId: string): Row => ({ id: `log-${dayId}`, program_day_id: dayId, profile_id: "client-1" });

const dayAt = (week: number, dow: string) =>
  db.rows.program_days.find((d) => d.week_number === week && d.day_of_week === dow);
const blocksOf = (dayId: unknown) =>
  db.rows.program_day_blocks.filter((b) => b.day_id === dayId).map((b) => (b.content as { html: string }).html);

const cell = (weekNumber: number, dayOfWeek: string) => ({ seriesId: "s1", weekNumber, dayOfWeek });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.fail.clear();
  db.nextId = 1;
  db.rows = {
    program_days: [
      day("src-lun", 1, "lunes", "Origen lunes"),
      day("src-vie", 1, "viernes", "Origen viernes"),
      day("dst-lun", 2, "lunes", "Destino lunes"),
      day("dst-vie", 2, "viernes", "Destino viernes"),
    ],
    program_day_blocks: [
      block("src-lun", "uno"), block("src-lun", "dos", 1),
      block("src-vie", "tres"),
      block("dst-lun", "viejo lunes"),
      block("dst-vie", "viejo viernes"),
    ],
    progress_logs: [],
  };
});

describe("deleteDay", () => {
  it("removes a day without records together with its blocks", async () => {
    expect(await deleteDay("dst-lun")).toEqual({});

    expect(dayAt(2, "lunes")).toBeUndefined();
    expect(blocksOf("dst-lun")).toEqual([]);
  });

  it("keeps a day with client records whole and says why", async () => {
    db.rows.progress_logs = [log("dst-lun")];

    const { error } = await deleteDay("dst-lun");

    expect(error).toContain("registros de clientes");
    expect(dayAt(2, "lunes")).toBeDefined();
    expect(blocksOf("dst-lun")).toEqual(["viejo lunes"]);
  });

  it("keeps the blocks when the deletion fails, without leaking the error", async () => {
    db.fail.add("program_days.delete");

    const { error } = await deleteDay("dst-lun");

    expect(error).toBeTruthy();
    expect(error).not.toContain("internal detail");
    expect(blocksOf("dst-lun")).toEqual(["viejo lunes"]);
  });
});

describe("cloneDay", () => {
  it("returns an error when the source day is missing", async () => {
    expect((await cloneDay("missing", cell(3, "lunes"), false)).error).toBe("Día origen no encontrado");
  });

  it("copies the details and every block into an empty cell", async () => {
    const res = await cloneDay("src-lun", cell(3, "lunes"), false);

    expect(res.error).toBeUndefined();
    expect(dayAt(3, "lunes")).toMatchObject({ id: res.dayId, title: "Origen lunes", published: true });
    expect(blocksOf(res.dayId)).toEqual(["uno", "dos"]);
  });

  it("reports an occupied cell without touching it", async () => {
    const res = await cloneDay("src-lun", cell(2, "lunes"), false);

    expect(res).toMatchObject({ occupied: true });
    expect(res.error).toBeTruthy();
    expect(blocksOf("dst-lun")).toEqual(["viejo lunes"]);
  });

  it("overwrites a day without records", async () => {
    const res = await cloneDay("src-lun", cell(2, "lunes"), true);

    expect(res.error).toBeUndefined();
    expect(dayAt(2, "lunes")).toMatchObject({ id: res.dayId, title: "Origen lunes" });
    expect(blocksOf(res.dayId)).toEqual(["uno", "dos"]);
  });

  it("refuses to overwrite a day with client records", async () => {
    db.rows.progress_logs = [log("dst-lun")];

    const { error } = await cloneDay("src-lun", cell(2, "lunes"), true);

    expect(error).toContain("registros de clientes");
    expect(dayAt(2, "lunes")).toMatchObject({ id: "dst-lun", title: "Destino lunes" });
    expect(blocksOf("dst-lun")).toEqual(["viejo lunes"]);
  });

  it.each(["progress_logs.select", "program_day_blocks.select", "rpc.save_day_blocks"])(
    "leaves the destination unchanged when %s fails",
    async (call) => {
      db.fail.add(call);

      const res = await cloneDay("src-lun", cell(2, "lunes"), true);

      expect(res.error).toBeTruthy();
      expect(res.occupied).toBeUndefined();
      expect(dayAt(2, "lunes")).toMatchObject({ id: "dst-lun", title: "Destino lunes" });
      expect(blocksOf("dst-lun")).toEqual(["viejo lunes"]);
    }
  );

  it("reports an error when the details of an overwritten day cannot be saved", async () => {
    db.fail.add("program_days.update");

    expect((await cloneDay("src-lun", cell(2, "lunes"), true)).error).toBeTruthy();
  });

  it("leaves an empty cell empty when the blocks cannot be saved", async () => {
    db.fail.add("rpc.save_day_blocks");

    const res = await cloneDay("src-lun", cell(3, "lunes"), false);

    expect(res.error).toBeTruthy();
    expect(res.dayId).toBeUndefined();
    expect(dayAt(3, "lunes")).toBeUndefined();
  });

  it("copies nothing when the source blocks cannot be read", async () => {
    db.fail.add("program_day_blocks.select");

    const res = await cloneDay("src-lun", cell(3, "lunes"), false);

    expect(res.error).toBeTruthy();
    expect(res.occupied).toBeUndefined();
    expect(dayAt(3, "lunes")).toBeUndefined();
  });
});

describe("cloneWeek", () => {
  it("returns an error when the source week has no days", async () => {
    expect((await cloneWeek("s1", 4, 2, false)).error).toBe("La semana origen no tiene días");
  });

  it("copies every day into an empty week", async () => {
    expect(await cloneWeek("s1", 1, 3, false)).toEqual({});

    expect(blocksOf(dayAt(3, "lunes")?.id)).toEqual(["uno", "dos"]);
    expect(blocksOf(dayAt(3, "viernes")?.id)).toEqual(["tres"]);
  });

  it("copies nothing when a destination day is occupied and overwriting was not confirmed", async () => {
    db.rows.program_days = db.rows.program_days.filter((d) => d.id !== "dst-lun");

    const res = await cloneWeek("s1", 1, 2, false);

    expect(res).toMatchObject({ occupied: true });
    expect(dayAt(2, "lunes")).toBeUndefined();
  });

  it("copies nothing and names the day when one has client records", async () => {
    db.rows.progress_logs = [log("dst-vie")];

    const { error } = await cloneWeek("s1", 1, 2, true);

    expect(error).toContain("registros de clientes");
    expect(error).toContain("viernes");
    expect(blocksOf("dst-lun")).toEqual(["viejo lunes"]);
    expect(blocksOf("dst-vie")).toEqual(["viejo viernes"]);
  });

  it("finds a logged day even when another one has more records than a response can hold", async () => {
    db.rows.progress_logs = [
      ...Array.from({ length: 1000 }, (_, i) => ({ ...log("dst-lun"), id: `log-${i}` })),
      log("dst-vie"),
    ];

    const { error } = await cloneWeek("s1", 1, 2, true);

    expect(error).toContain("lunes, viernes");
  });

  it("ignores records on destination days that the source week does not replace", async () => {
    db.rows.program_days.push(day("dst-mie", 2, "miercoles", "Destino miércoles"));
    db.rows.progress_logs = [log("dst-mie")];

    expect(await cloneWeek("s1", 1, 2, true)).toEqual({});
    expect(dayAt(2, "miercoles")).toMatchObject({ title: "Destino miércoles" });
  });

  it.each(["progress_logs.select", "program_days.select"])("copies nothing when %s fails", async (call) => {
    db.fail.add(call);

    const res = await cloneWeek("s1", 1, 2, true);

    expect(res.error).toBeTruthy();
    expect(res.occupied).toBeUndefined();
    expect(blocksOf("dst-lun")).toEqual(["viejo lunes"]);
  });
});
