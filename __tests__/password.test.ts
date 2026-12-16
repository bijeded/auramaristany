import { describe, it, expect } from "vitest";
import { newPasswordError } from "@/lib/auth/password";

describe("newPasswordError", () => {
  it("acepta 8 caracteres escritos dos veces igual", () => {
    expect(newPasswordError("12345678", "12345678")).toBeNull();
  });

  it("rechaza menos de 8", () => {
    expect(newPasswordError("1234567", "1234567")).toBe(
      "La contraseña debe tener al menos 8 caracteres."
    );
  });

  it("rechaza dos distintas", () => {
    expect(newPasswordError("12345678", "12345679")).toBe("Las contraseñas no coinciden.");
  });
});
