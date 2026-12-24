import { describe, it, expect, vi, beforeEach } from "vitest";

// `params` llega como promesa: leído sin `await`, el guard de suscripción activa no encuentra filas
// y deja pasar el borrado.

type Filter = [column: string, value: unknown];
interface Query {
  table: string;
  op: "select" | "delete";
  filters: Filter[];
}

const { getUser, state } = vi.hoisted(() => ({
  getUser: vi.fn(),
  state: {
    queries: [] as Query[],
    rows: {} as Record<string, Record<string, unknown>[]>,
    removed: [] as string[][],
    deletedUsers: [] as unknown[],
    /** Lecturas de tabla que fallan, o "storage". */
    fail: new Set<string>(),
  },
}));

const DB_ERROR = { message: "connection lost: internal detail" };

/** Cliente falso que filtra de verdad por los `.eq()` recibidos. */
function fakeClient() {
  return {
    auth: {
      getUser,
      admin: {
        deleteUser: async (id: unknown) => {
          state.deletedUsers.push(id);
          return { error: null };
        },
      },
    },
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          if (state.fail.has("storage")) return { data: null, error: DB_ERROR };
          state.removed.push(paths);
          return { data: [], error: null };
        },
      }),
    },
    from(table: string) {
      const query: Query = { table, op: "select", filters: [] };
      state.queries.push(query);
      const matches = () =>
        (state.rows[table] ?? []).filter((row) => query.filters.every(([c, v]) => row[c] === v));
      const builder = {
        select: () => builder,
        delete: () => {
          query.op = "delete";
          return builder;
        },
        eq: (column: string, value: unknown) => {
          query.filters.push([column, value]);
          return builder;
        },
        single: async () => ({ data: matches()[0] ?? null, error: null }),
        maybeSingle: async () => ({ data: matches()[0] ?? null, error: null }),
        then: (resolve: (r: unknown) => unknown) =>
          resolve(state.fail.has(table) ? { data: null, error: DB_ERROR } : { data: matches(), error: null }),
      };
      return builder;
    },
  };
}

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => fakeClient()) }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: vi.fn(() => fakeClient()) }));

import { DELETE as deleteOwnPhoto } from "@/app/api/portal/photos/[id]/route";
import { DELETE as deleteClient } from "@/app/api/admin/clients/[clientId]/route";
import { POST as uploadContent } from "@/app/api/admin/upload/route";
import { DELETE as deleteClientPhoto } from "@/app/api/admin/clients/[clientId]/photos/[photoId]/route";

const req = new Request("http://localhost/", { method: "DELETE" });
const deletes = () => state.queries.filter((q) => q.op === "delete");

beforeEach(() => {
  state.queries = [];
  state.removed = [];
  state.deletedUsers = [];
  state.fail.clear();
  state.rows = {
    profiles: [
      { id: "admin-1", role: "admin" },
      { id: "client-1", role: "client" },
    ],
    progress_photos: [
      { id: "photo-1", profile_id: "client-1", storage_path: "client-1/a.jpg" },
      { id: "photo-2", profile_id: "client-2", storage_path: "client-2/b.jpg" },
    ],
    subscriptions: [],
  };
});

describe("DELETE /api/portal/photos/[id]", () => {
  beforeEach(() => {
    getUser.mockReset().mockResolvedValue({ data: { user: { id: "client-1" } } });
  });

  it("borra la foto propia con el id de la URL", async () => {
    const res = await deleteOwnPhoto(req, { params: Promise.resolve({ id: "photo-1" }) });

    expect(res.status).toBe(200);
    expect(state.removed).toEqual([["client-1/a.jpg"]]);
    expect(deletes()).toEqual([
      { table: "progress_photos", op: "delete", filters: [["id", "photo-1"]] },
    ]);
  });

  it("no borra la foto de otra persona", async () => {
    const res = await deleteOwnPhoto(req, { params: Promise.resolve({ id: "photo-2" }) });

    expect(res.status).toBe(404);
    expect(state.queries[0].filters).toEqual([
      ["id", "photo-2"],
      ["profile_id", "client-1"],
    ]);
    expect(deletes()).toEqual([]);
  });
});

describe("las rutas de admin", () => {
  const routes = {
    "borrar cliente": () => deleteClient(req, { params: Promise.resolve({ clientId: "client-1" }) }),
    "borrar foto": () =>
      deleteClientPhoto(req, { params: Promise.resolve({ clientId: "client-1", photoId: "photo-1" }) }),
    "subir archivo": () => uploadContent(new Request("http://localhost/", { method: "POST", body: new FormData() })),
  };

  it.each(Object.entries(routes))("%s: 401 sin sesión y 403 sin ser admin, sin tocar nada", async (_name, call) => {
    getUser.mockReset().mockResolvedValueOnce({ data: { user: null } });
    const anonymous = await call();
    expect([anonymous.status, await anonymous.json()]).toEqual([401, { error: "No autenticado" }]);

    getUser.mockResolvedValueOnce({ data: { user: { id: "client-1" } } });
    const client = await call();
    expect([client.status, await client.json()]).toEqual([403, { error: "No autorizado" }]);

    expect(state.queries.filter((q) => q.table !== "profiles")).toEqual([]);
    expect(state.removed).toEqual([]);
    expect(state.deletedUsers).toEqual([]);
  });
});

describe("DELETE /api/admin/clients/[clientId]", () => {
  const call = () => deleteClient(req, { params: Promise.resolve({ clientId: "client-1" }) });

  beforeEach(() => {
    getUser.mockReset().mockResolvedValue({ data: { user: { id: "admin-1" } } });
  });

  it("borra a la cliente de la URL y sus fotos", async () => {
    state.rows.subscriptions = [{ profile_id: "client-1", status: "canceled" }];

    const res = await call();

    expect(res.status).toBe(200);
    expect(state.removed).toEqual([["client-1/a.jpg"]]);
    expect(state.deletedUsers).toEqual(["client-1"]);
  });

  it("una suscripción activa bloquea el borrado", async () => {
    state.rows.subscriptions = [{ profile_id: "client-1", status: "active" }];

    const res = await call();

    expect(res.status).toBe(409);
    expect(state.removed).toEqual([]);
    expect(state.deletedUsers).toEqual([]);
  });

  it.each(["subscriptions", "progress_photos", "storage"])("no borra nada si falla %s", async (failing) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.fail.add(failing);

    const res = await call();

    expect(res.status).toBe(500);
    expect((await res.json()).error).not.toContain("internal detail");
    expect(state.removed).toEqual([]);
    expect(state.deletedUsers).toEqual([]);
  });
});

describe("DELETE /api/admin/clients/[clientId]/photos/[photoId]", () => {
  beforeEach(() => {
    getUser.mockReset().mockResolvedValue({ data: { user: { id: "admin-1" } } });
  });

  it("borra la foto con los dos ids de la URL", async () => {
    const res = await deleteClientPhoto(req, {
      params: Promise.resolve({ clientId: "client-1", photoId: "photo-1" }),
    });

    expect(res.status).toBe(200);
    expect(state.removed).toEqual([["client-1/a.jpg"]]);
    expect(deletes()).toEqual([
      { table: "progress_photos", op: "delete", filters: [["id", "photo-1"]] },
    ]);
  });

  it("no borra una foto que no es de esa cliente", async () => {
    const res = await deleteClientPhoto(req, {
      params: Promise.resolve({ clientId: "client-1", photoId: "photo-2" }),
    });

    expect(res.status).toBe(404);
    expect(state.queries.at(-1)?.filters).toEqual([
      ["id", "photo-2"],
      ["profile_id", "client-1"],
    ]);
    expect(deletes()).toEqual([]);
  });
});
