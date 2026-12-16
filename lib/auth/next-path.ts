/** Sólo sirve de base para resolver la ruta; ningún sitio real puede llamarse así. */
const PLACEHOLDER_ORIGIN = "https://este-sitio.invalid";

/**
 * El destino pedido en `?next=`, o `null` si no es una ruta de este sitio.
 *
 * Se resuelve como lo haría el navegador, en vez de mirar cómo empieza el
 * texto: `/\otro.com`, `/<tab>/otro.com` y `/..//otro.com` empiezan con una
 * sola barra y terminan en otro sitio. Por lo mismo se devuelve la ruta ya
 * resuelta, nunca el texto recibido.
 *
 * `new URL` y no `URL.parse`: Safari 16.4, nuestro mínimo, no tiene la segunda.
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
