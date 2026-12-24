import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { loadPage, auth } = vi.hoisted(() => ({
  loadPage: vi.fn(),
  auth: { verifyOtp: vi.fn(), resend: vi.fn() },
}));

vi.mock("@/lib/load-page", () => ({ loadPage }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));

import { ConfirmAccountForm } from "@/components/auth/ConfirmAccountForm";

const INVALID = "Este enlace ya no sirve";
const PROVIDER_TEXT = "provider text in English";
const rejected = (status: number) => ({ error: { message: PROVIDER_TEXT, status } });
const CHECKOUT = "/checkout/strong-fit";

beforeEach(() => {
  loadPage.mockReset();
  auth.verifyOtp.mockReset().mockResolvedValue({ error: null });
  auth.resend.mockReset().mockResolvedValue({ error: null });
});

const confirm = () => fireEvent.click(screen.getByRole("button", { name: "Confirmar mi cuenta" }));

describe("confirmar la cuenta", () => {
  // Un escáner de correo que abre el enlace no debe gastarlo.
  it("abrir el enlace no lo gasta", () => {
    render(<ConfirmAccountForm tokenHash="abc" next={null} />);
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });

  it("el botón confirma y lleva al destino con una carga completa", async () => {
    render(<ConfirmAccountForm tokenHash="abc" next={CHECKOUT} />);
    confirm();

    await waitFor(() => expect(loadPage).toHaveBeenCalledWith(CHECKOUT));
    expect(auth.verifyOtp).toHaveBeenCalledTimes(1);
    expect(auth.verifyOtp).toHaveBeenCalledWith({ type: "email", token_hash: "abc" });
  });

  it("sin destino va a Hoy", async () => {
    render(<ConfirmAccountForm tokenHash="abc" next={null} />);
    confirm();
    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/portal/today"));
  });

  it("sin conexión conserva el botón, y el segundo intento confirma", async () => {
    auth.verifyOtp.mockResolvedValueOnce(rejected(0));
    render(<ConfirmAccountForm tokenHash="abc" next={null} />);
    confirm();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Revisa tu conexión");
    expect(alert).not.toHaveTextContent(PROVIDER_TEXT);
    expect(screen.queryByText(INVALID)).toBeNull();

    confirm();
    await waitFor(() => expect(loadPage).toHaveBeenCalled());
  });
});

describe("enlace que ya no sirve", () => {
  it("lo explica y ofrece iniciar sesión sin perder el destino", async () => {
    auth.verifyOtp.mockResolvedValue(rejected(403));
    render(<ConfirmAccountForm tokenHash="abc" next={CHECKOUT} />);
    confirm();

    expect(await screen.findByText(INVALID)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
      "href",
      "/auth/login?next=%2Fcheckout%2Fstrong-fit"
    );
    expect(loadPage).not.toHaveBeenCalled();
  });

  it("sin datos del enlace muestra lo mismo", () => {
    render(<ConfirmAccountForm tokenHash={null} next={null} />);
    expect(screen.getByText(INVALID)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute("href", "/auth/login");
    expect(screen.queryByRole("button", { name: "Confirmar mi cuenta" })).toBeNull();
  });
});

describe("pedir otro enlace", () => {
  const request = () => {
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "a@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviarme otro enlace" }));
  };

  it("lo pide con el mismo destino y no dice si la cuenta existe", async () => {
    render(<ConfirmAccountForm tokenHash={null} next={CHECKOUT} />);
    request();

    expect(await screen.findByText(/Si hay una cuenta por confirmar con ese correo/)).toBeInTheDocument();
    expect(auth.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "a@example.test",
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=%2Fcheckout%2Fstrong-fit` },
    });
  });

  it("si se rechaza, avisa en español y deja volver a intentar", async () => {
    auth.resend.mockResolvedValueOnce(rejected(429));
    render(<ConfirmAccountForm tokenHash={null} next={null} />);
    request();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Espera un minuto");
    expect(alert).not.toHaveTextContent(PROVIDER_TEXT);

    request();
    expect(await screen.findByText(/Si hay una cuenta por confirmar/)).toBeInTheDocument();
  });
});
