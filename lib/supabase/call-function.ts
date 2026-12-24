import type { SupabaseServer } from "./server";

export interface FunctionResult<T> {
  data: T | null;
  error: { code?: string; message: string } | null;
}

/**
 * Llama a una función de Postgres. `Functions` de types.ts se queda vacío (regla 10), así que se tipa aquí.
 * ⚠ El cast va en el CLIENTE, no en el método: sacar `rpc` lo desligaría de `this` y fallaría en producción.
 */
export function callFunction<T = null>(
  supabase: SupabaseServer,
  fn: string,
  args: Record<string, unknown>
): Promise<FunctionResult<T>> {
  // keep: rpc tipado en el cliente (regla 10).
  const client = supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<FunctionResult<T>>;
  };
  return client.rpc(fn, args);
}
