import { describe, it, expect } from "vitest";
import { safeNextPath } from "@/lib/auth/next-path";

describe("safeNextPath", () => {
  it.each([
    "/portal/today",
    "/checkout/strong-fit?x=1#plan",
    "/checkout/strong-fit?volver=https://otro.example",
  ])("conserva una ruta de este sitio: %s", (raw) => {
    expect(safeNextPath(raw)).toBe(raw);
  });

  it.each([
    ["nada", null],
    ["vacío", ""],
    ["otro sitio", "https://otro.example/x"],
    ["otro sitio sin protocolo", "//otro.example"],
    ["barra invertida", "/\\otro.example"],
    ["tabulador entre barras", "/\t/otro.example"],
    ["salto de línea entre barras", "/\n/otro.example"],
    ["segmento de punto que deja dos barras", "/..//otro.example"],
    ["segmento de punto escapado", "/%2e%2e//otro.example"],
    ["segmento de punto con barra invertida", "/.\\\\otro.example"],
    ["javascript", "javascript:alert(1)"],
    ["sin barra inicial", "portal/today"],
    ["dirección imposible de leer", "//["],
  ])("rechaza %s", (_, raw) => {
    expect(safeNextPath(raw)).toBeNull();
  });
});
