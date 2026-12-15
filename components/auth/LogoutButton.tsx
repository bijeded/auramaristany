"use client";

import { createClient } from "@/lib/supabase/client";
import { loadPage } from "@/lib/load-page";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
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
