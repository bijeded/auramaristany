// TTL de las URLs firmadas de fotos: quedan en el payload RSC/HTML, así que 10 min.
export const SIGNED_URL_TTL_SECONDS = 600;

/**
 * Si una foto que no cargó amerita pedir enlaces nuevos: ya vencieron, y no se pidieron hace menos de una
 * vida de enlace. Lo segundo evita un ciclo si el archivo no existe o el reloj del dispositivo va adelantado.
 */
export function shouldRenewLinks(
  { expiresAt, renewedAt }: { expiresAt: number | undefined; renewedAt: number | null },
  now: number
): boolean {
  if (expiresAt === undefined || now < expiresAt) return false;
  return renewedAt === null || now - renewedAt >= SIGNED_URL_TTL_SECONDS * 1000;
}
