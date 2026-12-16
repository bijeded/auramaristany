"use client";

import { useState } from "react";
import Link from "next/link";
import type { AuthError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { loadPage } from "@/lib/load-page";
import { newPasswordError } from "@/lib/auth/password";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const TRY_AGAIN = "No pudimos guardar tu contraseña. Revisa tu conexión e intenta de nuevo.";

const PASSWORD_REJECTED: Record<string, string> = {
  same_password: "Elige una contraseña distinta a la anterior.",
  weak_password: "Elige una contraseña más segura.",
};

/** Supabase dijo que no al enlace. Sin red (0), con límite (429) o caído (5xx), el enlace puede seguir bien. */
function isLinkRejected({ status = 0 }: AuthError): boolean {
  return status >= 400 && status < 500 && status !== 429;
}

export function UpdatePasswordForm({ tokenHash }: { tokenHash: string | null }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [linkInvalid, setLinkInvalid] = useState(!tokenHash);
  // El enlace se gasta al comprobarlo; un segundo intento de contraseña se lo salta.
  const [verified, setVerified] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!tokenHash) return;

    const passwordError = newPasswordError(password, confirm);
    setError(passwordError);
    if (passwordError) return;

    setLoading(true);
    const supabase = createClient();

    if (!verified) {
      const { error: linkError } = await supabase.auth.verifyOtp({
        type: "recovery",
        token_hash: tokenHash,
      });
      if (linkError) {
        // Aquí se termina, aunque haya una sesión abierta: puede ser de otra
        // persona, y seguir le cambiaría a ella la contraseña.
        if (isLinkRejected(linkError)) setLinkInvalid(true);
        else setError(TRY_AGAIN);
        setLoading(false);
        return;
      }
      setVerified(true);
    }

    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(PASSWORD_REJECTED[updateError.code ?? ""] ?? TRY_AGAIN);
      setLoading(false);
      return;
    }

    // Carga completa: comprobar el enlace pudo cambiar de persona en este
    // navegador. El proxy lleva a cada quien a su inicio.
    loadPage("/portal/today");
  }

  if (linkInvalid) {
    return (
      <div className="rounded-xl bg-white p-8 text-center" style={{ boxShadow: "var(--shadow-card)" }}>
        <h1 className="font-head text-2xl font-semibold mb-3">Este enlace ya no sirve</h1>
        <p className="text-sm leading-relaxed mb-6" style={{ color: "var(--gris-texto)" }}>
          Puede que haya vencido o que ya lo hayas usado. Pide otro y te llegará en unos minutos.
        </p>
        <Button asChild className="w-full h-12" style={{ background: "var(--lavanda)", color: "#fff" }}>
          <Link href="/auth/reset-password">Pedir otro enlace</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-white p-7" style={{ boxShadow: "var(--shadow-card)" }}>
      <h1 className="font-head text-2xl font-semibold text-center mb-2">Crea tu nueva contraseña</h1>
      <p className="text-sm text-center mb-6" style={{ color: "var(--gris-texto)" }}>
        Al guardarla entrarás directo a tu cuenta.
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="password">Nueva contraseña</Label>
          <Input
            id="password"
            type="password"
            className="h-12"
            placeholder="Mínimo 8 caracteres"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="new-password"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm">Confirmar contraseña</Label>
          <Input
            id="confirm"
            type="password"
            className="h-12"
            placeholder="Repite tu contraseña"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            autoComplete="new-password"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium" style={{ color: "var(--error-text)" }}>
            {error}
          </p>
        )}
        <Button
          type="submit"
          disabled={loading}
          className="w-full h-12"
          style={{ background: "var(--lavanda)", color: "#fff" }}
        >
          {loading ? "Guardando..." : "Guardar contraseña"}
        </Button>
      </form>
    </div>
  );
}
