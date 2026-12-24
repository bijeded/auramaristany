"use client";

import { loadPage } from "@/lib/load-page";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  async function handleLogout() {
    let auth;
    try {
      // Al pulsar y no antes: pesa 62 KB y aquí sólo sirve para salir.
      const { createClient } = await import("@/lib/supabase/client");
      auth = createClient().auth;
    } catch {
      // No se descargó (sin red, o un despliegue nuevo): la sesión sigue abierta y no debe parecer cerrada.
      loadPage(window.location.pathname + window.location.search);
      return;
    }
    await auth.signOut();
    // Carga completa: no deja guardada en el navegador ninguna página suya.
    loadPage("/auth/login");
  }

  return (
    <Button
      className="w-full"
      style={{ background: "var(--lavanda)", color: "#fff" }}
      onClick={handleLogout}
    >
      Cerrar sesión
    </Button>
  );
}
