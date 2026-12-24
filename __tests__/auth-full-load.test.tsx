import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { loadPage, router, auth, params, download } = vi.hoisted(() => ({
  download: { fails: false },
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
vi.mock("@/lib/supabase/client", () => ({
  // Un módulo que no se descargó falla al usarse: lo más cerca que llega el mock.
  get createClient() {
    if (download.fails) throw new Error("Failed to load chunk");
    return () => ({ auth });
  },
}));

import { LoginForm } from "@/components/auth/LoginForm";
import { LogoutButton } from "@/components/auth/LogoutButton";

beforeEach(() => {
  loadPage.mockReset();
  router.push.mockReset();
  auth.signInWithPassword.mockReset().mockResolvedValue({ error: null });
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  params.value = "";
  download.fails = false;
});

const signIn = () => {
  render(<LoginForm />);
  fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "a@example.test" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "secreta-1" } });
  fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
};

// El router guarda redirects de quien usó antes el navegador; una carga completa no hereda nada.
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

  it("salir cierra la sesión y luego hace una carga completa al inicio de sesión", async () => {
    render(<LogoutButton />);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/auth/login"));
    expect(auth.signOut.mock.invocationCallOrder[0]).toBeLessThan(loadPage.mock.invocationCallOrder[0]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("si no se descarga lo necesario para salir, recarga la misma página", async () => {
    download.fails = true;
    window.history.replaceState(null, "", "/portal/settings?page=2");
    render(<LogoutButton />);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/portal/settings?page=2"));
    expect(loadPage).not.toHaveBeenCalledWith("/auth/login");
  });
});
