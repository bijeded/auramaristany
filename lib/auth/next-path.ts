/** Sólo sirve de base para resolver la ruta; ningún sitio real puede llamarse así. */
const PLACEHOLDER_ORIGIN = "https://este-sitio.invalid";

/**
 * El destino de `?next=`, o `null` si no es una ruta de este sitio. Se resuelve como el navegador
 * (`/\otro.com` o `/..//otro.com` salen del sitio) y se devuelve la ruta resuelta, nunca el texto.
 * `new URL` y no `URL.parse`: Safari 16.4, nuestro mínimo, no la tiene.
 */
export function safeNextPath(raw: string | null): string | null {
  if (!raw?.startsWith("/")) return null;

  let url: URL;
  try {
    url = new URL(raw, PLACEHOLDER_ORIGIN);
  } catch {
    return null;
  }

  if (url.origin !== PLACEHOLDER_ORIGIN || url.pathname.startsWith("//")) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}
