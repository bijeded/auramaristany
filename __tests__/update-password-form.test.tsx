import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { loadPage, auth } = vi.hoisted(() => ({
  loadPage: vi.fn(),
  auth: { verifyOtp: vi.fn(), updateUser: vi.fn() },
}));

vi.mock("@/lib/load-page", () => ({ loadPage }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));

import { UpdatePasswordForm } from "@/components/auth/UpdatePasswordForm";

const INVALID = "Este enlace ya no sirve";
const PROVIDER_TEXT = "provider text in English";
const rejected = (status: number, code?: string) => ({
  error: { message: PROVIDER_TEXT, status, code },
});

beforeEach(() => {
  loadPage.mockReset();
  auth.verifyOtp.mockReset().mockResolvedValue({ error: null });
  auth.updateUser.mockReset().mockResolvedValue({ error: null });
});

const submit = (password = "secreta-1", confirm = password) => {
  fireEvent.change(screen.getByLabelText("Nueva contraseña"), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Confirmar contraseña"), { target: { value: confirm } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }));
};

describe("UpdatePasswordForm", () => {
  it("sin datos del enlace, explica y ofrece pedir otro", () => {
    render(<UpdatePasswordForm tokenHash={null} />);

    expect(screen.getByText(INVALID)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pedir otro enlace" })).toHaveAttribute(
      "href",
      "/auth/reset-password"
    );
    expect(screen.queryByLabelText("Nueva contraseña")).toBeNull();
  });

  it("abrir el enlace no lo gasta", () => {
    render(<UpdatePasswordForm tokenHash="abc" />);
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });

  it.each([
    ["corta", "corta", "La contraseña debe tener al menos 8 caracteres."],
    ["secreta-1", "secreta-2", "Las contraseñas no coinciden."],
  ])("una contraseña que no cumple no gasta el enlace", async (password, confirm, message) => {
    render(<UpdatePasswordForm tokenHash="abc" />);
    submit(password, confirm);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("comprueba el enlace, cambia la contraseña y entra con una carga completa", async () => {
    render(<UpdatePasswordForm tokenHash="abc" />);
    submit();

    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/portal/today"));
    expect(auth.verifyOtp).toHaveBeenCalledWith({ type: "recovery", token_hash: "abc" });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "secreta-1" });
    expect(auth.verifyOtp.mock.invocationCallOrder[0]).toBeLessThan(
      auth.updateUser.mock.invocationCallOrder[0]
    );
  });

  // Con un enlace vencido en un navegador donde otra persona tiene sesión,
  // seguir adelante cambiaría la contraseña de esa otra persona.
  it("un enlace rechazado nunca cambia una contraseña", async () => {
    auth.verifyOtp.mockResolvedValue(rejected(403, "otp_expired"));
    render(<UpdatePasswordForm tokenHash="abc" />);
    submit();

    await screen.findByText(INVALID);
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(loadPage).not.toHaveBeenCalled();
    expect(screen.queryByText(PROVIDER_TEXT)).toBeNull();
  });

  it.each([
    ["same_password", "Elige una contraseña distinta a la anterior."],
    ["weak_password", "Elige una contraseña más segura."],
  ])("tras %s se corrige sin volver a gastar el enlace", async (code, message) => {
    auth.updateUser.mockResolvedValueOnce(rejected(422, code));
    render(<UpdatePasswordForm tokenHash="abc" />);
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);

    submit("secreta-2");
    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/portal/today"));
    expect(auth.verifyOtp).toHaveBeenCalledTimes(1);
    expect(auth.updateUser).toHaveBeenLastCalledWith({ password: "secreta-2" });
  });

  it.each([
    ["sin red", 0],
    ["demasiados intentos", 429],
    ["fallo del servidor", 503],
  ])("%s al comprobar el enlace: conserva el formulario", async (_, status) => {
    auth.verifyOtp.mockResolvedValueOnce(rejected(status));
    render(<UpdatePasswordForm tokenHash="abc" />);
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos guardar tu contraseña");
    expect(screen.queryByText(INVALID)).toBeNull();
    expect(auth.updateUser).not.toHaveBeenCalled();

    submit();
    await waitFor(() => expect(loadPage).toHaveBeenCalledWith("/portal/today"));
    expect(auth.verifyOtp).toHaveBeenCalledTimes(2);
  });
});
