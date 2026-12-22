import { describe, it, expect, vi, beforeEach } from "vitest";

// Fake Supabase: registra toda escritura, para que un `update` por pregunta haga fallar el test.
const calls: { op: string; table?: string; fn?: string; args?: unknown }[] = [];
let rpcError: { code: string; message: string } | null = null;
let adminOk = true;
// Filas que dice tocar la base; `null` = una por par.
let rpcRowsUpdated: number | null = null;

const fakeSupabase = {
  from: (table: string) => ({
    update: (payload: unknown) => ({
      eq: (_col: string, val: unknown) => {
        calls.push({ op: "update", table, args: { payload, id: val } });
        return Promise.resolve({ error: null });
      },
    }),
  }),
  // Función normal, no arrow, y comprueba su receptor: supabase-js lee `this.rest` (regla 10).
  rpc(this: unknown, fn: string, args: unknown) {
    if (this !== fakeSupabase) {
      calls.push({ op: "rpc-sin-receptor", fn });
      return Promise.resolve({
        data: null,
        error: { message: "rpc llamada sin su receptor: this.rest sería undefined" },
      });
    }
    calls.push({ op: "rpc", fn, args });
    // Como la función real: un desajuste es un error, nunca un "ok".
    const { payload } = args as { payload: unknown[] };
    const touched = rpcRowsUpdated ?? payload.length;
    if (rpcError) return Promise.resolve({ data: null, error: rpcError });
    if (touched !== payload.length) {
      return Promise.resolve({
        data: null,
        error: { message: `orden parcial: ${touched} de ${payload.length} preguntas` },
      });
    }
    return Promise.resolve({ data: touched, error: null });
  },
};

vi.mock("@/lib/admin/auth", () => ({
  requireAdmin: vi.fn(async () =>
    adminOk
      ? { ok: true, supabase: fakeSupabase }
      : { ok: false, error: "No autorizado." }
  ),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { reorderQuestions } from "@/lib/admin/onboardingActions";

// Ids reales: la acción valida que sean uuid antes de tocar la base.
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  calls.length = 0;
  rpcError = null;
  adminOk = true;
  rpcRowsUpdated = null;
});

describe("reorderQuestions", () => {
  it("guarda el orden completo en UNA sola escritura", async () => {
    // Act
    const r = await reorderQuestions([A, B, C]);

    // Assert — una escritura, no una por pregunta.
    expect(r.error).toBeUndefined();
    expect(calls.filter((c) => c.op === "update")).toHaveLength(0);
    expect(calls.filter((c) => c.op === "rpc")).toHaveLength(1);
  });

  it("manda las posiciones que calcula reindexOrder, desde 0 y consecutivas", async () => {
    // Act
    await reorderQuestions([A, B, C]);

    // Assert
    const rpc = calls.find((c) => c.op === "rpc");
    expect(rpc?.fn).toBe("reorder_onboarding_questions");
    expect(rpc?.args).toEqual({
      payload: [
        { id: A, sort_order: 0 },
        { id: B, sort_order: 1 },
        { id: C, sort_order: 2 },
      ],
    });
  });

  // Sacar `supabase.rpc` a una variable compila y pasa los tests, y da 500 en el navegador.
  it("llama a rpc COMO MÉTODO del cliente, sin perder el receptor", async () => {
    // Act
    const r = await reorderQuestions([A, B]);

    // Assert
    expect(calls.some((c) => c.op === "rpc-sin-receptor")).toBe(false);
    expect(r.error).toBeUndefined();
  });

  it("una lista vacía no escribe nada", async () => {
    // Act
    const r = await reorderQuestions([]);

    // Assert
    expect(r.error).toBeUndefined();
    expect(calls).toHaveLength(0);
  });

  // Regla 4: los ids sembrados a mano no son RFC 4122 y aun así son válidos.
  it("acepta un id sembrado a mano", async () => {
    // Arrange
    const seeded = "00000000-0000-0000-0002-000000000010";

    // Act
    const r = await reorderQuestions([seeded, A]);

    // Assert
    expect(r.error).toBeUndefined();
    expect(calls.find((c) => c.op === "rpc")?.args).toEqual({
      payload: [
        { id: seeded, sort_order: 0 },
        { id: A, sort_order: 1 },
      ],
    });
  });

  it("rechaza un id sembrado mal formado sin tocar la base", async () => {
    // Act — le falta un dígito al último grupo
    const r = await reorderQuestions(["00000000-0000-0000-0002-00000000001", A]);

    // Assert
    expect(r.error).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it("rechaza ids que no son uuid sin tocar la base", async () => {
    // Act
    const r = await reorderQuestions(["no-soy-un-uuid", B]);

    // Assert
    expect(r.error).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it("rechaza una lista desproporcionada sin tocar la base", async () => {
    // Arrange — el cuestionario no se acerca a 200 preguntas
    const many = Array.from({ length: 201 }, (_, i) =>
      `${String(i).padStart(8, "0")}-1111-4111-8111-111111111111`
    );

    // Act
    const r = await reorderQuestions(many);

    // Assert
    expect(r.error).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it("si la escritura falla devuelve error genérico y no filtra el detalle de Postgres", async () => {
    // Arrange
    rpcError = { code: "42883", message: "function reorder_onboarding_questions(jsonb) does not exist" };

    // Act
    const r = await reorderQuestions([A]);

    // Assert
    expect(r.error).toBeTruthy();
    expect(r.error).not.toContain("42883");
    expect(r.error).not.toContain("does not exist");
  });

  // Si no tocó todas, falla dentro de la función y se deshace: "error" significa "no se escribió nada".
  it("si no se actualizaron todas las preguntas, falla en vez de mentir", async () => {
    // Arrange — se piden 3, la base sólo tocó 2
    rpcRowsUpdated = 2;

    // Act
    const r = await reorderQuestions([A, B, C]);

    // Assert
    expect(r.error).toBeTruthy();
  });

  it("cero filas tocadas también falla", async () => {
    // Arrange — es lo que ve alguien a quien RLS no deja escribir
    rpcRowsUpdated = 0;

    // Act
    const r = await reorderQuestions([A]);

    // Assert
    expect(r.error).toBeTruthy();
  });

  it("quien no es admin no escribe nada", async () => {
    // Arrange
    adminOk = false;

    // Act
    const r = await reorderQuestions([A, B]);

    // Assert — la autorización sigue siendo de requireAdmin.
    expect(r.error).toBe("No autorizado.");
    expect(calls).toHaveLength(0);
  });
});
