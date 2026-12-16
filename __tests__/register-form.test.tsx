import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { auth, params } = vi.hoisted(() => ({
  auth: { signUp: vi.fn() },
  params: { value: "" },
}));

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(params.value) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));

import { RegisterForm } from "@/components/auth/RegisterForm";

beforeEach(() => {
  auth.signUp.mockReset().mockResolvedValue({ error: null });
  params.value = "";
});

const register = (password = "secreta-1", confirm = password) => {
  render(<RegisterForm />);
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill("Nombre completo", "Ana");
  fill("Núm. Celular (con lada de país)", "+52 55 1234 5678");
  fill("Correo electrónico", "a@example.test");
  fill("Contraseña", password);
  fill("Confirmar contraseña", confirm);
  fireEvent.click(screen.getByText(/Acepto los/));
  fireEvent.click(screen.getByRole("button", { name: "Crear mi cuenta" }));
};

const links = async () => {
  const back = await screen.findByRole("link", { name: "Volver al inicio de sesión" });
  return {
    email: auth.signUp.mock.calls[0][0].options.emailRedirectTo as string,
    login: back.getAttribute("href"),
  };
};

describe("destino al registrarse", () => {
  it("desde un checkout, los dos enlaces lo conservan", async () => {
    params.value = "next=/checkout/strong-fit";
    register();

    const { email, login } = await links();
    expect(email).toBe(`${window.location.origin}/auth/callback?next=%2Fcheckout%2Fstrong-fit`);
    expect(login).toBe("/auth/login?next=%2Fcheckout%2Fstrong-fit");
  });

  it("con la dirección de otro sitio, ninguno lleva destino", async () => {
    params.value = "next=//otro.example";
    register();

    const { email, login } = await links();
    expect(email).toBe(`${window.location.origin}/auth/callback`);
    expect(login).toBe("/auth/login");
  });
});

describe("contraseña al registrarse", () => {
  it("avisa cuando no coinciden", async () => {
    register("secreta-1", "secreta-2");
    await screen.findByText("Las contraseñas no coinciden.");
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("avisa cuando es muy corta", async () => {
    register("corta");
    await screen.findByText("La contraseña debe tener al menos 8 caracteres.");
    await waitFor(() => expect(auth.signUp).not.toHaveBeenCalled());
  });
});
