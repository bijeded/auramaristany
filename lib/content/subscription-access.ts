// Única fuente de qué estados dan acceso al contenido (`past_due` = gracia de Stripe, con banner).
export const ACCESS_STATES = ["active", "trialing", "past_due"] as const;

export function subscriptionGrantsAccess(status: string): boolean {
  return (ACCESS_STATES as readonly string[]).includes(status);
}

// Graduadas: conservan el portal (cuenta, pagos, historial, fotos) pero no contenido nuevo. Van
// aparte de `ACCESS_STATES` para no servirles entrenamientos por todos sus llamadores.

/** Estados que conservan el portal sin dar contenido nuevo. */
export const GRADUATED_STATES = ["completed"] as const;

/**
 * Quién entra al portal, pague o haya terminado. Es un conjunto y no un predicado porque sus
 * lectores lo usan en SQL con `.in(...)` (D18).
 */
export const PORTAL_SHELL_STATES = [...ACCESS_STATES, ...GRADUATED_STATES] as const;

export function subscriptionIsGraduated(status: string): boolean {
  return (GRADUATED_STATES as readonly string[]).includes(status);
}

export type PortalTier = "paying" | "graduated" | "none";

/** El nivel a partir de todas sus suscripciones: pueden convivir una terminada y una pagada, y pagar gana. */
export function derivePortalTier(statuses: readonly string[]): PortalTier {
  if (statuses.some(subscriptionGrantsAccess)) return "paying";
  if (statuses.some(subscriptionIsGraduated)) return "graduated";
  return "none";
}
