import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";

const { loadPage, router, state } = vi.hoisted(() => ({
  loadPage: vi.fn(),
  router: { replace: vi.fn() },
  state: { onboardingCompleted: true },
}));

vi.mock("@/lib/load-page", () => ({ loadPage }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (table: string) => {
      const builder = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: async () => ({ data: { id: "sub-1" } }),
        single: async () => ({
          data: table === "profiles" ? { onboarding_completed: state.onboardingCompleted } : null,
        }),
      };
      return builder;
    },
  }),
}));

import ActivandoPage from "@/app/portal/activando/page";

beforeEach(() => {
  loadPage.mockReset();
  router.replace.mockReset();
});

// La barra del portal ya precargó "Hoy" cuando aún redirigía a "Sin
// suscripción". Con `router.replace` se seguiría ese redirect viejo después de
// pagar; una carga completa vuelve a preguntar al servidor.
describe("/portal/activando", () => {
  it.each([
    [true, "/portal/today"],
    [false, "/onboarding/questionnaire"],
  ])("con onboarding completo = %s sale con una carga completa a %s", async (done, path) => {
    state.onboardingCompleted = done;

    render(<ActivandoPage />);

    await waitFor(() => expect(loadPage).toHaveBeenCalledWith(path));
    expect(router.replace).not.toHaveBeenCalled();
  });
});
