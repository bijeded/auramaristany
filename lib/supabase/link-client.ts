import { createClient } from "@supabase/supabase-js";

/**
 * Cliente de navegador cuya sesión vive sólo en memoria, aparte de las cookies.
 *
 * Para actuar como la persona de un enlace de correo sin tocar a quien tenga la
 * sesión abierta: el cliente de `client.ts` usa la sesión que haya en las
 * cookies en ese instante, y otra pestaña puede haberla cambiado.
 */
export function createLinkClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "aura-enlace",
      },
    }
  );
}
