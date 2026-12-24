import { ConfirmAccountForm } from "@/components/auth/ConfirmAccountForm";
import { confirmationDestination } from "@/lib/auth/confirmation-link";

/**
 * Destino del correo "Confirm signup". Su enlace vive en Supabase (Authentication → Email
 * Templates) y debe ser
 * `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&redirect_to={{ .RedirectTo }}`;
 * el de por defecto sólo sirve en el navegador donde se registró. Abrir la página no gasta el enlace.
 */
export default async function ConfirmAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string | string[]; redirect_to?: string | string[] }>;
}) {
  const { token_hash, redirect_to } = await searchParams;
  const tokenHash = typeof token_hash === "string" && token_hash ? token_hash : null;
  const next = confirmationDestination(typeof redirect_to === "string" ? redirect_to : null);
  // `key`: otro enlace empieza de cero.
  return <ConfirmAccountForm key={tokenHash} tokenHash={tokenHash} next={next} />;
}
