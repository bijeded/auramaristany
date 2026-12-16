import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createLinkClient } from "@/lib/supabase/link-client";

const USER = { id: "persona-del-enlace", aud: "authenticated", email: "a@example.test" };
const jwt = (payload: object) =>
  ["e30", btoa(JSON.stringify(payload)).replace(/=+$/, ""), "firma"].join(".");

const storage = { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() };

beforeEach(() => {
  storage.setItem.mockClear();
  vi.stubGlobal("localStorage", storage);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://proyecto.example.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubGlobal("fetch", vi.fn(async () =>
    Response.json({
      access_token: jwt({ sub: USER.id, exp: Math.floor(Date.now() / 1000) + 3600 }),
      refresh_token: "refresco",
      token_type: "bearer",
      expires_in: 3600,
      user: USER,
    })
  ));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("createLinkClient", () => {
  it("guarda la sesión del enlace en memoria, sin tocar la del navegador", async () => {
    const client = createLinkClient();
    const { error } = await client.auth.verifyOtp({ type: "recovery", token_hash: "abc" });

    expect(error).toBeNull();
    expect((await client.auth.getSession()).data.session?.user.id).toBe(USER.id);
    expect(document.cookie).toBe("");
    expect(storage.setItem.mock.calls.filter(([key]) => key === "aura-enlace")).toEqual([]);
    expect((await createLinkClient().auth.getSession()).data.session).toBeNull();
  });
});
