import { UpdatePasswordForm } from "@/components/auth/UpdatePasswordForm";

/**
 * Aquí llega el correo "Reset password". Su enlace vive en el panel de Supabase
 * (Authentication → Email Templates), fuera del repo, y tiene que ser:
 *
 *   {{ .SiteURL }}/auth/reset-password/update?token_hash={{ .TokenHash }}
 *
 * Con el enlace por defecto (`{{ .ConfirmationURL }}`) no llega `token_hash`.
 * Esta página sólo lo lee: abrirla no gasta el enlace.
 */
export default async function UpdatePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string | string[] }>;
}) {
  const { token_hash } = await searchParams;
  const tokenHash = typeof token_hash === "string" && token_hash ? token_hash : null;
  // `key`: otro enlace empieza de cero, sin la sesión del anterior.
  return <UpdatePasswordForm key={tokenHash} tokenHash={tokenHash} />;
}
