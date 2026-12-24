"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { loadPage } from "@/lib/load-page";
import { confirmationRedirect } from "@/lib/auth/confirmation-link";
import { isLinkRejected } from "@/lib/auth/link-rejected";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ConfirmAccountForm({ tokenHash, next }: { tokenHash: string | null; next: string | null }) {
  const [linkInvalid, setLinkInvalid] = useState(!tokenHash);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleConfirm() {
    if (!tokenHash) return;
    setError(null);
    setLoading(true);

    const { error } = await createClient().auth.verifyOtp({ type: "email", token_hash: tokenHash });
    if (error) {
      if (isLinkRejected(error)) setLinkInvalid(true);
      else setError("No pudimos confirmar tu cuenta. Revisa tu conexión e intenta de nuevo.");
      setLoading(false);
      return;
    }

    // Carga completa: pudo cambiar la persona de este navegador.
    loadPage(next ?? "/portal/today");
  }

  if (linkInvalid) return <UnusableLink next={next} />;

  return (
    <div className="rounded-xl bg-white p-8 text-center" style={{ boxShadow: "var(--shadow-card)" }}>
      <h1 className="font-head text-2xl font-semibold mb-3">Ya casi terminas</h1>
      <p className="text-sm leading-relaxed mb-6" style={{ color: "var(--gris-texto)" }}>
        Confirma tu cuenta y entrarás directo.
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium mb-4" style={{ color: "var(--error-text)" }}>
          {error}
        </p>
      )}
      <Button
        onClick={handleConfirm}
        disabled={loading}
        className="w-full h-12"
        style={{ background: "var(--lavanda)", color: "#fff" }}
      >
        {loading ? "Confirmando..." : "Confirmar mi cuenta"}
      </Button>
    </div>
  );
}

/** Supabase da el mismo error a un enlace usado y a uno vencido, así que el texto sirve para los dos. */
function UnusableLink({ next }: { next: string | null }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const loginHref = `/auth/login${next ? `?next=${encodeURIComponent(next)}` : ""}`;

  async function handleResend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const { error } = await createClient().auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: confirmationRedirect(window.location.origin, next) },
    });
    setLoading(false);
    if (error) setError("No pudimos enviar el enlace. Espera un minuto e intenta de nuevo.");
    else setSent(true);
  }

  if (sent) {
    return (
      <div className="rounded-xl bg-white p-8 text-center" style={{ boxShadow: "var(--shadow-card)" }}>
        <h1 className="font-head text-2xl font-semibold mb-3">Revisa tu correo</h1>
        <p className="text-sm leading-relaxed mb-6" style={{ color: "var(--gris-texto)" }}>
          Si hay una cuenta por confirmar con ese correo, recibirás un enlace en los próximos minutos.
        </p>
        <Button asChild variant="outline" className="w-full h-12">
          <Link href={loginHref}>Volver al inicio de sesión</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-white p-7" style={{ boxShadow: "var(--shadow-card)" }}>
      <h1 className="font-head text-2xl font-semibold text-center mb-3">Este enlace ya no sirve</h1>
      <p className="text-sm leading-relaxed text-center mb-6" style={{ color: "var(--gris-texto)" }}>
        Puede que tu cuenta ya esté confirmada. Intenta iniciar sesión.
      </p>
      <Button asChild className="w-full h-12" style={{ background: "var(--lavanda)", color: "#fff" }}>
        <Link href={loginHref}>Iniciar sesión</Link>
      </Button>

      <form
        onSubmit={handleResend}
        className="space-y-4 mt-6 pt-6 border-t"
        style={{ borderColor: "var(--gris-linea)" }}
      >
        <p className="text-sm leading-relaxed" style={{ color: "var(--gris-texto)" }}>
          ¿No puedes entrar? Te enviamos otro enlace para confirmar tu cuenta.
        </p>
        <div className="space-y-1.5">
          <Label htmlFor="email">Correo electrónico</Label>
          <Input
            id="email"
            type="email"
            className="h-12"
            placeholder="tucorreo@ejemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium" style={{ color: "var(--error-text)" }}>
            {error}
          </p>
        )}
        <Button type="submit" variant="outline" disabled={loading} className="w-full h-12">
          {loading ? "Enviando..." : "Enviarme otro enlace"}
        </Button>
      </form>
    </div>
  );
}
