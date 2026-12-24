import { describe, it, expect } from "vitest";
import { callFunction } from "@/lib/supabase/call-function";
import type { SupabaseServer } from "@/lib/supabase/server";

describe("callFunction", () => {
  // El `rpc` real lee `this`: desligado del cliente falla sólo en producción (regla 10).
  it("llama a rpc sobre su cliente y devuelve su respuesta", async () => {
    const client = {
      rpc(this: unknown, fn: string, args: Record<string, unknown>) {
        return Promise.resolve({ data: [this === client, fn, args], error: null });
      },
    };

    const res = await callFunction(client as unknown as SupabaseServer, "save_day_blocks", { p_day_id: "d1" });

    expect(res).toEqual({ data: [true, "save_day_blocks", { p_day_id: "d1" }], error: null });
  });
});
