import { describe, it, expect, vi, beforeEach } from "vitest";

const { exchangeCodeForSession } = vi.hoisted(() => ({ exchangeCodeForSession: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession } }),
}));

import { GET } from "@/app/auth/callback/route";
import { confirmationDestination } from "@/lib/auth/confirmation-link";

const ORIGIN = "https://app.example.test";

const visit = async (next?: string) => {
  const url = new URL("/auth/callback?code=abc", ORIGIN);
  if (next !== undefined) url.searchParams.set("next", next);
  return (await GET(new Request(url))).headers.get("location");
};

beforeEach(() => {
  exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
});

describe("callback de confirmación", () => {
  it("respeta un destino de este sitio", async () => {
    expect(await visit("/checkout/strong-fit")).toBe(`${ORIGIN}/checkout/strong-fit`);
  });

  // Las demás formas se prueban en next-path.test.ts; ésta pasa los filtros ingenuos.
  it("nunca manda a otro sitio", async () => {
    expect(await visit("/..//otro.example")).toBe(`${ORIGIN}/portal/today`);
  });

  it("sin destino va a Hoy", async () => {
    expect(await visit()).toBe(`${ORIGIN}/portal/today`);
  });

  // Otro navegador, o un enlace vencido: la pantalla de confirmar lo explica.
  it("si el código no sirve, va a la pantalla que lo explica, con el destino", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: "x" } });

    const location = new URL((await visit("/checkout/strong-fit"))!);
    expect(location.origin + location.pathname).toBe(`${ORIGIN}/auth/confirm`);
    expect(confirmationDestination(location.searchParams.get("redirect_to"))).toBe("/checkout/strong-fit");
  });

  it("sin código hace lo mismo, y descarta un destino de otro sitio", async () => {
    const url = new URL("/auth/callback?error_code=otp_expired&next=//otro.example", ORIGIN);
    const location = new URL((await GET(new Request(url))).headers.get("location")!);

    expect(location.origin + location.pathname).toBe(`${ORIGIN}/auth/confirm`);
    expect(location.href).not.toContain("otro.example");
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
  });
});
