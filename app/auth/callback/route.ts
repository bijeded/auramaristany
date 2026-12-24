import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { confirmationRedirect } from "@/lib/auth/confirmation-link";
import { safeNextPath } from "@/lib/auth/next-path";

/**
 * Enlace de confirmación por defecto de Supabase: sólo entra en el navegador donde se registró. Los
 * correos nuevos van a `/auth/confirm`; éste queda para los ya enviados.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next ?? "/portal/today", request.url));
    }
  }

  // Sin token, esa pantalla explica que el enlace ya no sirve y qué hacer.
  const explained = new URL("/auth/confirm", request.url);
  if (next) explained.searchParams.set("redirect_to", confirmationRedirect("", next));
  return NextResponse.redirect(explained);
}
