import { describe, it, expect, vi, beforeEach } from "vitest";

const { getUser, revalidatePath, results } = vi.hoisted(() => ({
  getUser: vi.fn(),
  revalidatePath: vi.fn(),
  results: {
    upsertError: null as null | { message: string },
    profileError: null as null | { message: string },
    saved: new Map<string, unknown>(),
  },
}));

vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser },
    from: (table: string) =>
      table === "onboarding_questions"
        ? { select: () => ({ eq: async () => ({ data: [{ id: "q1", is_required: true }] }) }) }
        : {
            // Como la tabla real: `profile_id` es único, y sin `onConflict` el
            // upsert resuelve por la clave primaria, que aquí nunca se manda.
            upsert: async (
              row: { profile_id: string; responses: unknown },
              options?: { onConflict?: string }
            ) => {
              if (results.upsertError) return { error: results.upsertError };
              if (results.saved.has(row.profile_id) && options?.onConflict !== "profile_id") {
                return { error: { code: "23505", message: "duplicate key value" } };
              }
              results.saved.set(row.profile_id, row.responses);
              return { error: null };
            },
            update: () => ({ eq: async () => ({ error: results.profileError }) }),
          },
  })),
}));

import { submitOnboarding } from "@/lib/onboarding/responsesActions";

beforeEach(() => {
  getUser.mockReset().mockResolvedValue({ data: { user: { id: "u1" } } });
  revalidatePath.mockReset();
  results.upsertError = null;
  results.profileError = null;
  results.saved.clear();
});

// El navegador guardó "Hoy → cuestionario" mientras faltaba el onboarding. Si no
// se borra al guardar, `router.push("/portal/today")` sigue ese redirect viejo y
// la cliente se queda en una página en blanco.
describe("submitOnboarding", () => {
  it("al guardar borra las páginas que el navegador tenía guardadas", async () => {
    expect(await submitOnboarding({ q1: "Maestra" })).toEqual({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("si no se guardó, no toca nada", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    results.upsertError = { message: "boom" };

    expect((await submitOnboarding({ q1: "Maestra" })).ok).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  // D41: si las respuestas se guardaban pero el perfil no, cada reintento
  // chocaba con la fila ya guardada y la cliente nunca terminaba el onboarding.
  it("se puede reintentar cuando las respuestas se guardaron pero el perfil no", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    results.profileError = { message: "boom" };
    expect((await submitOnboarding({ q1: "Maestra" })).ok).toBe(false);

    results.profileError = null;
    expect(await submitOnboarding({ q1: "Doctora" })).toEqual({ ok: true });
    expect(results.saved.get("u1")).toEqual({ q1: "Doctora" });
  });
});
