import { describe, it, expect, vi, beforeEach } from "vitest";

const { exchangeCodeForSession } = vi.hoisted(() => ({ exchangeCodeForSession: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession } }),
}));

import { GET } from "@/app/auth/callback/route";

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

  it.each(["//otro.example", "/\\otro.example", "/..//otro.example", "https://otro.example"])(
    "nunca manda a otro sitio: %s",
    async (next) => {
      expect(await visit(next)).toBe(`${ORIGIN}/portal/today`);
    }
  );

  it("sin destino va a Hoy", async () => {
    expect(await visit()).toBe(`${ORIGIN}/portal/today`);
  });

  it("si el código no sirve, vuelve al inicio de sesión", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: "x" } });
    expect(await visit("/checkout/strong-fit")).toBe(`${ORIGIN}/auth/login?error=callback_failed`);
  });
});
