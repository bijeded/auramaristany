import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { getUser, upsertProgressLog, getAccessSubscriptionId } = vi.hoisted(() => ({
  getUser: vi.fn(),
  upsertProgressLog: vi.fn(),
  getAccessSubscriptionId: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth: { getUser } })),
}));
vi.mock("@/lib/content/queries", () => ({ upsertProgressLog, getAccessSubscriptionId }));

import { POST } from "@/app/api/portal/progress/route";

const SAVED_AT = "2026-12-15T18:00:00.5+00:00";
const DAY_ID = "00000000-0000-0000-0002-000000000010";
const validBody = {
  dayId: DAY_ID,
  logDate: "2026-12-15",
  exercisesDone: { ex1: { completed: true, series: [] } },
  generalNotes: "Listo",
  completed: true,
};

const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/portal/progress", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime("2026-12-15T18:00:00Z");
  vi.stubEnv("DEV_DATE", "");
  getUser.mockReset().mockResolvedValue({ data: { user: { id: "u1" } } });
  getAccessSubscriptionId.mockReset().mockResolvedValue("sub-server");
  upsertProgressLog.mockReset().mockResolvedValue({ id: "log-1", updated_at: SAVED_AT });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("POST /api/portal/progress", () => {
  it("guarda con la fecha de hoy e informa que el día sigue vigente", async () => {
    const res = await post(validBody);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "log-1", isCurrentDay: true, savedAt: SAVED_AT });
    expect(upsertProgressLog).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", programDayId: DAY_ID, logDate: "2026-12-15" })
    );
  });

  it("guarda el día anterior bajo SU fecha, no la de hoy", async () => {
    const res = await post({ ...validBody, logDate: "2026-12-14" });

    expect(await res.json()).toEqual({ id: "log-1", isCurrentDay: false, savedAt: SAVED_AT });
    expect(upsertProgressLog).toHaveBeenCalledWith(
      expect.objectContaining({ logDate: "2026-12-14" })
    );
  });

  it.each(["2026-12-13", "2026-12-16"])("rechaza %s con 409 sin escribir", async (logDate) => {
    const res = await post({ ...validBody, logDate });

    expect(res.status).toBe(409);
    expect(upsertProgressLog).not.toHaveBeenCalled();
  });

  // 19:30 del 15 de diciembre en México; en UTC ya es día 16.
  describe("después de las 18:00 en México", () => {
    beforeEach(() => {
      vi.setSystemTime("2026-12-16T01:30:00Z");
    });

    it.each([
      ["2026-12-15", true],
      ["2026-12-14", false],
    ])("acepta %s (isCurrentDay: %s)", async (logDate, isCurrentDay) => {
      const res = await post({ ...validBody, logDate });

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ id: "log-1", isCurrentDay, savedAt: SAVED_AT });
    });

    it("rechaza la fecha de UTC, que en México aún es mañana", async () => {
      const res = await post({ ...validBody, logDate: "2026-12-16" });

      expect(res.status).toBe(409);
      expect(upsertProgressLog).not.toHaveBeenCalled();
    });
  });

  it("a las 00:05 acepta el formulario abierto la noche anterior, con su fecha", async () => {
    vi.setSystemTime("2026-12-16T06:05:00Z");

    const res = await post(validBody);

    expect(await res.json()).toEqual({ id: "log-1", isCurrentDay: false, savedAt: SAVED_AT });
    expect(upsertProgressLog).toHaveBeenCalledWith(
      expect.objectContaining({ logDate: "2026-12-15" })
    );
  });

  it.each([
    ["sin logDate", { ...validBody, logDate: undefined }],
    ["logDate con otro formato", { ...validBody, logDate: "15/12/2026" }],
    ["logDate imposible", { ...validBody, logDate: "2026-13-45" }],
    ["dayId que no es un id", { ...validBody, dayId: "day1" }],
    ["sin ejercicios", { ...validBody, exercisesDone: undefined }],
    ["JSON ilegible", "{no"],
  ])("responde 400 sin escribir: %s", async (_label, body) => {
    const res = await post(body);

    expect(res.status).toBe(400);
    expect(upsertProgressLog).not.toHaveBeenCalled();
  });

  it("responde 401 sin sesión", async () => {
    getUser.mockResolvedValue({ data: { user: null } });

    const res = await post(validBody);

    expect(res.status).toBe(401);
    expect(upsertProgressLog).not.toHaveBeenCalled();
  });

  it("ignora el subscriptionId del body (EDGE-5)", async () => {
    await post({ ...validBody, subscriptionId: "sub-ajena" });

    expect(upsertProgressLog).toHaveBeenCalledWith(
      expect.objectContaining({ subscriptionId: "sub-server" })
    );
  });

  it("responde 500 genérico si el guardado falla", async () => {
    upsertProgressLog.mockResolvedValue(null);

    const res = await post(validBody);

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Save failed" });
  });
});
