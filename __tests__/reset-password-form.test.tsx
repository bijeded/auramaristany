import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const { auth } = vi.hoisted(() => ({ auth: { resetPasswordForEmail: vi.fn() } }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));

import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

beforeEach(() => {
  auth.resetPasswordForEmail.mockReset().mockResolvedValue({ error: null });
});

const request = () => {
  fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "a@example.test" } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar enlace" }));
};

describe("ResetPasswordForm", () => {
  it("confirma sin decir si la cuenta existe", async () => {
    render(<ResetPasswordForm />);
    request();

    await screen.findByText(/Si existe una cuenta con ese correo/);
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("a@example.test");
  });

  it("si falla, avisa en español y deja intentar de nuevo", async () => {
    auth.resetPasswordForEmail.mockResolvedValueOnce({
      error: { message: "For security purposes, you can only request this after 47 seconds." },
    });
    render(<ResetPasswordForm />);
    request();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos enviar el enlace. Espera un minuto e intenta de nuevo."
    );
    expect(screen.queryByText(/security purposes/)).toBeNull();

    request();
    await screen.findByText("Revisa tu correo");
  });
});
