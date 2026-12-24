// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { fail } = vi.hoisted(() => ({ fail: new Set<string>() }));

/** Cliente falso: falla con un detalle interno en las llamadas de `fail` ("tabla.operación" o "storage"). */
function fakeClient() {
  const result = (call: string, data: unknown) =>
    fail.has(call) ? { data: null, error: { message: "internal detail" } } : { data, error: null };
  return {
    auth: { getUser: async () => ({ data: { user: { id: "client-1" } } }) },
    storage: { from: () => ({ upload: async () => result("storage", {}), remove: async () => ({ error: null }) }) },
    from: (table: string) => ({
      select: () => ({
        eq: async () => ({ count: 0, error: null }),
        lt: async () => result(`${table}.select`, [{ id: "m1" }]),
      }),
      insert: () => ({ select: () => ({ single: async () => result(`${table}.insert`, { id: "photo-1" }) }) }),
      delete: () => ({ in: async () => result(`${table}.delete`, null) }),
    }),
  };
}

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => fakeClient()) }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: vi.fn(() => fakeClient()) }));

import { POST as uploadPhoto } from "@/app/api/portal/photos/route";
import { GET as purgeMessages } from "@/app/api/cron/purge-messages/route";

const upload = () => {
  const body = new FormData();
  body.set("file", new File(["x"], "foto.jpg", { type: "image/jpeg" }));
  return uploadPhoto(new Request("http://localhost/api/portal/photos", { method: "POST", body }));
};
const purge = () =>
  purgeMessages(new Request("http://localhost/api/cron/purge-messages", { headers: { authorization: "Bearer s3cret" } }));

beforeEach(() => {
  fail.clear();
  vi.stubEnv("CRON_SECRET", "s3cret");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());

describe("routes never return raw database text", () => {
  it.each([
    ["storage", upload],
    ["progress_photos.insert", upload],
    ["messages.select", purge],
    ["message_recipients.delete", purge],
    ["messages.delete", purge],
  ])("%s", async (call, request) => {
    expect((await request()).status).toBe(200);
    fail.add(call);

    const res = await request();

    expect(res.status).toBe(500);
    const { error } = await res.json();
    expect(error).toBeTruthy();
    expect(error).not.toContain("internal detail");
  });
});
