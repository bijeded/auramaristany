import { UpdatePasswordForm } from "@/components/auth/UpdatePasswordForm";

/**
 * Destino del correo "Reset password". Su enlace vive en Supabase (Authentication → Email
 * Templates) y debe ser `{{ .SiteURL }}/auth/reset-password/update?token_hash={{ .TokenHash }}`;
 * el de por defecto no trae `token_hash`. Abrir la página no gasta el enlace.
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
