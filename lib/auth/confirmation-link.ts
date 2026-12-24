import { safeNextPath } from "./next-path";

/** Sólo sirve de base para resolver la dirección; ningún sitio real puede llamarse así. */
const PLACEHOLDER_ORIGIN = "https://este-sitio.invalid";

/** La dirección que Supabase pone en el correo de confirmación (`{{ .RedirectTo }}`), con el destino dentro. */
export function confirmationRedirect(origin: string, next: string | null): string {
  return `${origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`;
}

/**
 * El destino que lleva esa dirección, o `null`. Sólo se lee su `next`: el sitio se ignora, para que
 * un enlace manipulado no lleve a otro.
 */
export function confirmationDestination(redirectTo: string | null): string | null {
  if (!redirectTo) return null;
  try {
    return safeNextPath(new URL(redirectTo, PLACEHOLDER_ORIGIN).searchParams.get("next"));
  } catch {
    return null;
  }
}
