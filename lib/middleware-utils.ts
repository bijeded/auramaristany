import type { UserRole } from "./supabase/types";

interface RedirectParams {
  pathname: string;
  hasSession: boolean;
  role: UserRole | null;
  onboardingCompleted: boolean;
  hasActiveSubscription: boolean;
  /** Terminó su programa: conserva el portal, no el contenido. */
  hasGraduatedSubscription?: boolean;
}

/**
 * Lo que alcanza una graduada. Lista de permitidos, para que una ruta nueva nazca cerrada.
 * `/portal/settings` es además su aterrizaje.
 */
export const GRADUATED_HOME = "/portal/settings";

const GRADUATED_ALLOWED_ROUTES: readonly string[] = [
  GRADUATED_HOME,
  "/portal/history",
  "/portal/messages",
  "/portal/sin-suscripcion",
  "/portal/activando",
];

/**
 * ¿Alcanza una graduada esta ruta? Rechaza segmentos `.`/`..` y escapes malformados, para no
 * depender de cómo normalice Next. La usa también la barra de navegación.
 */
export function graduatedMayReachRoute(pathname: string): boolean {
  // Se decodifica hasta que deja de cambiar (`%252e` → `%2e` → `.`); un escape malformado se rechaza.
  let decoded = pathname;
  for (let i = 0; i < 4; i++) {
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      return false;
    }
    if (next === decoded) break;
    decoded = next;
  }
  if (decoded.includes("%")) return false;
  const normalized = decoded.replace(/\/{2,}/g, "/");
  if (normalized.split("/").some((s) => s === "." || s === "..")) return false;

  // Se compara la ruta normalizada, no la de entrada.
  return GRADUATED_ALLOWED_ROUTES.some(
    (allowed) => normalized === allowed || normalized.startsWith(`${allowed}/`)
  );
}

/** Las pestañas de una graduada, filtradas por `href` contra la misma lista que el middleware. */
export function graduatedNavItems<T extends { href: string }>(items: readonly T[]): T[] {
  return items.filter((item) => graduatedMayReachRoute(item.href));
}

export function getRedirectPath(params: RedirectParams): string | null {
  const { hasSession, role, onboardingCompleted, hasActiveSubscription } = params;
  // Sin colapsar, `//portal/today` se saltaría todas las reglas.
  const pathname = params.pathname.replace(/\/{2,}/g, "/");
  // Si pagó otra después de terminar, vuelve a ser cliente de pleno derecho.
  const isGraduated = !hasActiveSubscription && params.hasGraduatedSubscription === true;

  const isProtectedRoute =
    pathname.startsWith("/portal") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/onboarding");

  if (!hasSession && isProtectedRoute) {
    return "/auth/login";
  }

  if (!hasSession) {
    return null;
  }

  if (hasSession && !role && isProtectedRoute) {
    return "/auth/login";
  }

  // Quien se graduó aterriza en su cuenta, no en Hoy.
  const clientHome = isGraduated ? GRADUATED_HOME : "/portal/today";

  if (hasSession && role && (pathname === "/auth/login" || pathname === "/auth/register")) {
    return role === "admin" ? "/admin/dashboard" : clientHome;
  }

  if (role === "admin" && pathname.startsWith("/portal")) {
    return "/admin/dashboard";
  }

  if (role === "client" && pathname.startsWith("/admin")) {
    return clientHome;
  }

  if (role === "client" && (pathname.startsWith("/portal") || pathname.startsWith("/onboarding"))) {
    if (pathname === "/portal/sin-suscripcion" || pathname === "/portal/activando") {
      return null; // Allow access — no-subscription page and payment processing page
    }
    if (isGraduated) {
      // Sin onboarding: ya lo hizo.
      return graduatedMayReachRoute(pathname) ? null : GRADUATED_HOME;
    }
    if (!hasActiveSubscription) {
      return "/portal/sin-suscripcion";
    }
    if (hasActiveSubscription && !onboardingCompleted && pathname.startsWith("/portal")) {
      return "/onboarding/questionnaire";
    }
  }

  return null;
}
