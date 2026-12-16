import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { loadPage, router, auth, params } = vi.hoisted(() => ({
  loadPage: vi.fn(),
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
  auth: { signInWithPassword: vi.fn(), signOut: vi.fn() },
  params: { value: "" },
}));

vi.mock("@/lib/load-page", () => ({ loadPage }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(params.value),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));

import { LoginForm } from "@/components/auth/LoginForm";
import { LogoutButton } from "@/components/auth/LogoutButton";

beforeEach(() => {
  loadPage.mockReset();
  router.push.mockReset();
  auth.signInWithPassword.mockReset().mockResolvedValue({ error: null });
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  params.value = "";
});

const signIn = () => {
  render(<LoginForm />);
  fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "a@example.test" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "secreta-1" } });
  fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
};

// El router guarda los redirects de quien usó antes el mismo navegador. Con
// `router.push`, quien entra después acababa en la página de la otra persona
// ("Sin suscripción"). Una carga completa no hereda nada.
describe("cambio de persona en el mismo navegador", () => {
  it("entrar hace una carga completa a Hoy", async () => {
    signIn();

    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/portal/today"));
    expect(router.push).not.toHaveBeenCalled();
  });

  it("entrar respeta el destino pedido en next", async () => {
    params.value = "next=/checkout/strong-fit";
    signIn();

    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/checkout/strong-fit"));
  });

  // Las demás formas se prueban en next-path.test.ts; ésta pasa los filtros ingenuos.
  it("entrar nunca manda a otro sitio", async () => {
    params.value = `next=${encodeURIComponent("/..//otro.example")}`;
    signIn();

    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/portal/today"));
  });

  it("con la contraseña equivocada no sale de la página", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: "x" } });
    signIn();

    await screen.findByText("Correo o contraseña incorrectos. Intenta de nuevo.");
    expect(loadPage).not.toHaveBeenCalled();
  });

  it("salir hace una carga completa al inicio de sesión", async () => {
    render(<LogoutButton />);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/auth/login"));
    expect(router.push).not.toHaveBeenCalled();
  });
});
