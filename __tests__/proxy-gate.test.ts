import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

type Row = Record<string, unknown>;

const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  profile: null as Row | null,
  subscriptions: [] as Row[],
  started: [] as string[],
  /** Si está, las lecturas de tablas esperan a que se resuelva. */
  hold: null as Promise<void> | null,
  holdUser: null as Promise<void> | null,
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => {
        db.started.push("user");
        await db.holdUser;
        return { data: { user: db.user } };
      },
    },
    from: (table: string) => {
      let statuses: string[] | null = null;
      const query = {
        select: () => query,
        eq: () => query,
        in: (_column: string, values: string[]) => {
          statuses = values;
          return query;
        },
        single: () => query,
        // PostgREST empieza la petición al esperarla.
        then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => {
          db.started.push(table);
          const data =
            table === "profiles"
              ? db.profile
              : db.subscriptions.filter((s) => !statuses || statuses.includes(s.status as string));
          return Promise.resolve(db.hold).then(() => ({ data })).then(resolve, reject);
        },
      };
      return query;
    },
  }),
}));

import { proxy } from "@/proxy";

const visit = async (path: string) => {
  const res = await proxy(new NextRequest(`http://app.test${path}`));
  const location = res.headers.get("location");
  return location ? new URL(location).pathname : null;
};

const given = (role: string | null, statuses: string[] = [], onboarded = true) => {
  db.user = role ? { id: "u1" } : null;
  db.profile = role ? { role, onboarding_completed: onboarded } : null;
  db.subscriptions = statuses.map((status) => ({ status }));
};

beforeEach(() => {
  given(null);
  db.started = [];
  db.hold = null;
  db.holdUser = null;
});

/** `null` = pasa; si no, a dónde manda. */
describe("a dónde llega cada quien", () => {
  it.each([
    ["sin sesión", null, [], true, { "/portal/today": "/auth/login", "/admin/dashboard": "/auth/login", "/auth/login": null }],
    ["admin", "admin", [], true, { "/portal/today": "/admin/dashboard", "/admin/dashboard": null }],
    ["admin con suscripción", "admin", ["active"], true, { "/portal/today": "/admin/dashboard", "/admin/dashboard": null }],
    ["cliente que paga", "client", ["active"], true, { "/portal/today": null, "/portal/settings": null, "/admin/dashboard": "/portal/today" }],
    ["cliente con pago pendiente", "client", ["past_due"], true, { "/portal/today": null }],
    ["cliente sin cuestionario", "client", ["active"], false, { "/portal/today": "/onboarding/questionnaire", "/onboarding/questionnaire": null }],
    ["cliente graduada", "client", ["completed"], true, { "/portal/today": "/portal/settings", "/portal/settings": null }],
    ["cliente sin suscripción", "client", ["canceled"], true, { "/portal/today": "/portal/sin-suscripcion", "/portal/sin-suscripcion": null }],
    ["terminó una y paga otra", "client", ["completed", "active"], true, { "/portal/today": null }],
  ] as [string, string | null, string[], boolean, Record<string, string | null>][])(
    "%s",
    async (_label, role, statuses, onboarded, routes) => {
      given(role, statuses, onboarded);
      const got: Record<string, string | null> = {};
      for (const path of Object.keys(routes)) got[path] = await visit(path);
      expect(got).toEqual(routes);
    }
  );
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("orden de las lecturas", () => {
  it("perfil y suscripciones se piden a la vez, después de la sesión", async () => {
    given("client", ["active"]);
    let releaseUser!: () => void;
    let releaseReads!: () => void;
    db.holdUser = new Promise((resolve) => { releaseUser = resolve; });
    db.hold = new Promise((resolve) => { releaseReads = resolve; });

    const visited = visit("/portal/today");
    await tick();
    expect(db.started).toEqual(["user"]);

    releaseUser();
    await tick();
    expect([...db.started].sort()).toEqual(["profiles", "subscriptions", "user"]);

    releaseReads();
    expect(await visited).toBeNull();
  });

  it("sin sesión no lee ninguna tabla", async () => {
    await visit("/portal/today");
    expect(db.started).toEqual(["user"]);
  });
});
