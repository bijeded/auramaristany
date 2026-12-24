import { describe, it, expect } from "vitest";
import { confirmationDestination, confirmationRedirect } from "@/lib/auth/confirmation-link";

const ORIGIN = "https://app.example.test";

describe("dirección que viaja en el correo de confirmación", () => {
  it("lleva el destino, si lo hay", () => {
    expect(confirmationRedirect(ORIGIN, "/checkout/strong-fit")).toBe(
      `${ORIGIN}/auth/callback?next=%2Fcheckout%2Fstrong-fit`
    );
    expect(confirmationRedirect(ORIGIN, null)).toBe(`${ORIGIN}/auth/callback`);
  });
});

describe("destino que vuelve en el enlace", () => {
  it("es el mismo que se mandó, con sus propios parámetros", () => {
    const next = "/checkout/strong-fit?x=1&y=2#plan";
    expect(confirmationDestination(confirmationRedirect(ORIGIN, next))).toBe(next);
  });

  // El sitio de la dirección no se usa: un enlace manipulado no puede sacar a nadie de aquí.
  it("ignora el sitio de la dirección", () => {
    expect(confirmationDestination("https://otro.example/x?next=/checkout/a")).toBe("/checkout/a");
    expect(confirmationDestination("https://otro.example/x")).toBeNull();
  });

  it.each(["//otro.example", "https://otro.example", "/..//otro.example"])(
    "descarta un destino de otro sitio: %s",
    (next) => {
      expect(confirmationDestination(confirmationRedirect(ORIGIN, next))).toBeNull();
    }
  );

  // Supabase manda sólo el sitio cuando la dirección no está en su lista.
  it.each([null, "", ORIGIN, "http://[", "texto"])("sin destino útil da null: %s", (raw) => {
    expect(confirmationDestination(raw)).toBeNull();
  });
});
