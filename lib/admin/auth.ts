import { createClient, type SupabaseServer } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

/** `status`: el código HTTP con que responde una ruta de API. */
export type AdminDenial = { ok: false; status: 401 | 403; error: string };
export type AdminDecision = { ok: true } | AdminDenial;

export function decideAdminAccess(
  user: { id: string } | null,
  role: string | null | undefined
): AdminDecision {
  if (!user) return { ok: false, status: 401, error: "No autenticado" };
  if (role !== "admin") return { ok: false, status: 403, error: "No autorizado" };
  return { ok: true };
}

export type AdminAuth =
  | { ok: true; supabase: SupabaseServer; user: { id: string } }
  | AdminDenial;

// Verifica sesión + rol admin. Para server actions y rutas de API.
export async function requireAdmin(): Promise<AdminAuth> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: prof } = user
    ? await supabase.from("profiles").select("role").eq("id", user.id).single()
    : { data: null };
  const decision = decideAdminAccess(user, (prof as { role?: string } | null)?.role);
  if (!decision.ok) return decision;
  return { ok: true, supabase, user: user! };
}

// Para Server Components de páginas admin: redirige si no es admin.
export async function requireAdminPage(): Promise<void> {
  const auth = await requireAdmin();
  if (!auth.ok) redirect("/portal/today");
}
