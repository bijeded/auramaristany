import type { AuthError } from "@supabase/supabase-js";

/** Supabase dijo que no al enlace. Sin red (0), con límite (429) o caído (5xx), reintentar puede servir. */
export function isLinkRejected({ status = 0 }: AuthError): boolean {
  return status >= 400 && status < 500 && status !== 429;
}
