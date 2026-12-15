import { describe, it, expect, vi, beforeEach } from "vitest";

const { getUser, revalidatePath, results } = vi.hoisted(() => ({
  getUser: vi.fn(),
  revalidatePath: vi.fn(),
  results: { upsertError: null as null | { message: string } },
}));

vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser },
    from: (table: string) =>
      table === "onboarding_questions"
        ? { select: () => ({ eq: async () => ({ data: [{ id: "q1", is_required: true }] }) }) }
        : {
            upsert: async () => ({ error: results.upsertError }),
            update: () => ({ eq: async () => ({ error: null }) }),
          },
  })),
}));

import { submitOnboarding } from "@/lib/onboarding/responsesActions";

beforeEach(() => {
  getUser.mockReset().mockResolvedValue({ data: { user: { id: "u1" } } });
  revalidatePath.mockReset();
  results.upsertError = null;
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
});
