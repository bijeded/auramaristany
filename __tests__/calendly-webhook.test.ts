// @vitest-environment node
import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type Row = Record<string, unknown>;

const { db } = vi.hoisted(() => ({
  db: { bookings: [] as Record<string, unknown>[], fail: new Set<string>() },
}));

const EMAIL = "cliente@example.com";
const PROFILES = [
  { id: "profile-1", email: EMAIL },
  { id: "profile-2", email: "otro.cliente@example.com" },
];

const oneOf = (hits: Row[]) =>
  hits.length > 1 ? { data: null, error: { code: "PGRST116", message: "multiple rows" } } : { data: hits[0] ?? null, error: null };

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from(table: string) {
      const failure = (op: string) =>
        db.fail.has(`${table}.${op}`)
          ? { data: null, error: { code: "XX000", message: `connection lost reading ${EMAIL}` } }
          : null;
      return {
        select: () => ({
          eq: (_c: string, email: string) => ({
            maybeSingle: async () => failure("select") ?? oneOf(PROFILES.filter((p) => p.email === email)),
          }),
          // Como PostgREST: `*` equivale a `%` y no se puede escapar.
          ilike: (_c: string, pattern: string) => ({
            maybeSingle: async () =>
              failure("select") ??
              oneOf(PROFILES.filter((p) => new RegExp(`^${pattern.replaceAll("*", ".*")}$`, "i").test(p.email))),
          }),
        }),
        upsert: async (row: Row, opts: { onConflict: string; ignoreDuplicates?: boolean }) => {
          const failed = failure("upsert");
          if (failed) return failed;
          const existing = db.bookings.find((b) => b[opts.onConflict] === row[opts.onConflict]);
          if (!existing) db.bookings.push({ ...row });
          else if (!opts.ignoreDuplicates) Object.assign(existing, row);
          return { data: null, error: null };
        },
        update: (patch: Row) => ({
          eq: (c: string, v: unknown) => {
            const run = async () => {
              const failed = failure("update");
              if (failed) return failed;
              const hits = db.bookings.filter((b) => b[c] === v);
              hits.forEach((b) => Object.assign(b, patch));
              return { data: hits, error: null };
            };
            return { select: run, then: (ok: (r: unknown) => unknown) => run().then(ok) };
          },
        }),
      };
    },
  }),
}));

import { POST } from "@/app/api/webhooks/calendly/route";

const KEY = "test-signing-key";

function send(event: "invitee.created" | "invitee.canceled", { email = EMAIL, invitee = "IN1" } = {}) {
  const body = JSON.stringify({
    event,
    payload: {
      email,
      uri: `https://api.calendly.com/scheduled_events/EV1/invitees/${invitee}`,
      scheduled_event: {
        uri: "https://api.calendly.com/scheduled_events/EV1",
        start_time: "2026-08-01T18:00:00.000000Z",
      },
    },
  });
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", KEY).update(`${t}.${body}`).digest("hex");
  return POST(
    new NextRequest("http://localhost/api/webhooks/calendly", {
      method: "POST",
      headers: { "calendly-webhook-signature": `t=${t},v1=${v1}` },
      body,
    })
  );
}

const statuses = () => db.bookings.map((b) => b.status);
let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  db.bookings = [];
  db.fail.clear();
  vi.stubEnv("CALENDLY_WEBHOOK_SIGNING_KEY", KEY);
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/webhooks/calendly", () => {
  it("saves a booking once however many times it is delivered", async () => {
    expect((await send("invitee.created")).status).toBe(200);
    expect((await send("invitee.created")).status).toBe(200);

    expect(db.bookings).toHaveLength(1);
    expect(db.bookings[0]).toMatchObject({ profile_id: "profile-1", status: "active" });
  });

  it("cancels an existing booking", async () => {
    await send("invitee.created");

    expect((await send("invitee.canceled")).status).toBe(200);
    expect(statuses()).toEqual(["canceled"]);
  });

  it.each(["invitee.created", "invitee.canceled"] as const)(
    "acknowledges %s for an unknown email without writing",
    async (event) => {
      expect((await send(event, { email: "otra@example.com" })).status).toBe(200);
      expect(db.bookings).toEqual([]);
    }
  );

  it.each(["*@example.com", "c*te@example.com", "c%te@example.com", "client_@example.com"])(
    "treats %s as a literal address, not as a pattern",
    async (email) => {
      expect((await send("invitee.created", { email })).status).toBe(200);
      expect(db.bookings).toEqual([]);
    }
  );

  it("matches the email whatever its case", async () => {
    await send("invitee.created", { email: "Cliente@Example.com" });

    expect(db.bookings[0]).toMatchObject({ profile_id: "profile-1" });
  });

  it.each(["profiles.select", "bookings.upsert"])(
    "asks for a retry when %s fails, and the retry saves the booking",
    async (call) => {
      db.fail.add(call);
      const res = await send("invitee.created");

      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain(EMAIL);
      expect(JSON.stringify(log.mock.calls)).not.toContain(EMAIL);

      db.fail.clear();
      expect((await send("invitee.created")).status).toBe(200);
      expect(statuses()).toEqual(["active"]);
    }
  );

  it("asks for a retry when the cancellation cannot be saved", async () => {
    await send("invitee.created");
    db.fail.add("bookings.update");
    const res = await send("invitee.canceled");

    expect(res.status).toBe(500);
    expect(JSON.stringify(log.mock.calls)).not.toContain(EMAIL);

    db.fail.clear();
    expect((await send("invitee.canceled")).status).toBe(200);
    expect(statuses()).toEqual(["canceled"]);
  });

  it("keeps a cancelled booking cancelled when the created event arrives again", async () => {
    await send("invitee.created");
    await send("invitee.canceled");

    expect((await send("invitee.created")).status).toBe(200);
    expect(statuses()).toEqual(["canceled"]);
  });

  it("ends cancelled when the cancellation arrives before the booking was saved", async () => {
    db.fail.add("bookings.upsert");
    await send("invitee.created");
    db.fail.clear();

    expect((await send("invitee.canceled")).status).toBe(200);
    expect((await send("invitee.created")).status).toBe(200);
    expect(statuses()).toEqual(["canceled"]);
  });

  it("saves a rescheduled call as a new active booking", async () => {
    await send("invitee.created");
    await send("invitee.canceled");
    await send("invitee.created", { invitee: "IN2" });

    expect(statuses()).toEqual(["canceled", "active"]);
  });
});
