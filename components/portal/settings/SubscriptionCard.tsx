import type { AccountSubscription } from "@/lib/portal/account-queries";
import { accountProgressLabel } from "@/lib/portal/account-queries";
import { repeatMarker } from "@/lib/portal/progress-display";
import { longDateLabel } from "@/lib/admin/date-helpers";
import { mexicoDay, storedDay } from "@/lib/calendar-day";
import type { CancellationState } from "@/lib/portal/cancellation";
import { BADGE_TONE } from "@/lib/ui/badge-tones";

// Etiquetas del portal, distintas a propósito de las del admin.
const STATUS_BADGE: Record<string, { text: string; bg: string; color: string }> = {
  active: { text: "Activa", ...BADGE_TONE.success },
  trialing: { text: "Prueba", ...BADGE_TONE.success },
  past_due: { text: "Pago pendiente", ...BADGE_TONE.warning },
  canceled: { text: "Cancelada", ...BADGE_TONE.neutral },
  unpaid: { text: "Sin pagar", ...BADGE_TONE.danger },
  // Terminar es un logro: sin esta entrada caería a "Cancelada".
  completed: { text: "Completada", ...BADGE_TONE.success },
};

function formatMoney(mxn: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(mxn);
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 items-center" style={{ marginBottom: 12 }}>
      <span className="font-body text-sm" style={{ color: "var(--gris-texto)" }}>{label}</span>
      <span className="font-body text-sm font-medium text-right" style={{ color: "var(--negro)" }}>{children}</span>
    </div>
  );
}

export function SubscriptionCard({
  subscription,
  state,
}: {
  subscription: AccountSubscription | null;
  // Ya derivado: la tarjeta no lo vuelve a deducir (regla 13).
  state: CancellationState;
}) {
  if (!subscription) {
    return (
      <div className="rounded-xl bg-white p-5" style={{ boxShadow: "var(--shadow-card)" }}>
        <p className="font-body text-sm" style={{ color: "var(--gris-texto)" }}>
          No tienes una suscripción activa.
        </p>
      </div>
    );
  }

  const badge = STATUS_BADGE[subscription.status] ?? STATUS_BADGE.canceled;
  // Terminada: ya no cobra.
  const isCompleted = state.kind === "completed";
  // Programada pero aún corriendo: sigue entrenando y no se le cobrará.
  const isCompleting = state.kind === "completing";
  // La baja en periodo de gracia tampoco vuelve a cobrar.
  const isEnding = state.kind === "grace";
  const progress = accountProgressLabel(subscription);
  const repeat = repeatMarker(subscription.content_loops, subscription.content_ordinal);

  return (
    <div className="rounded-xl bg-white p-5" style={{ boxShadow: "var(--shadow-card)" }}>
      <Row label="Programa">
        <span className="flex flex-col items-end gap-1">
          <span className="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium"
            style={{ background: "var(--lavanda-tint)", color: "var(--lavanda-dark)", whiteSpace: "nowrap" }}>
            {subscription.program_name}
          </span>
          <span className="font-body text-xs" style={{ color: "var(--gris-suave)" }}>
            {subscription.variant_name}
          </span>
        </span>
      </Row>
      <Row label="Estado">
        <span className="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium"
          style={{ background: badge.bg, color: badge.color }}>
          {badge.text}
        </span>
      </Row>
      <Row label="Fecha de inicio">{longDateLabel(storedDay(subscription.enrollment_date))}</Row>
      {subscription.current_period_end && (
        isCompleted ? (
          <Row label="Tu acceso terminó el">
            {longDateLabel(mexicoDay(subscription.current_period_end))}
          </Row>
        ) : isCompleting || isEnding ? (
          <Row label={isEnding ? "Tu acceso termina el" : "Tu último mes termina el"}>
            {longDateLabel(mexicoDay(subscription.current_period_end))}
          </Row>
        ) : (
          <Row label="Próximo cobro">
            {longDateLabel(mexicoDay(subscription.current_period_end))} · {formatMoney(subscription.price_mxn)}
          </Row>
        )
      )}
      {/* "Programa" es la variante que paga; ésta, el nivel que entrena. Rotulada para no parecer una contradicción. */}
      <div style={{ marginTop: 16 }}>
        <p className="font-body text-xs" style={{ marginBottom: 4, color: "var(--gris-texto)" }}>
          Mi progreso
        </p>
        <div className="flex justify-between" style={{ marginBottom: 6 }}>
          <span className="font-body text-xs font-semibold" style={{ color: "var(--negro)" }}>{progress.text}</span>
          {/* Sin duración, la posición sin barra. */}
          {progress.percent !== null && (
            <span className="font-body text-xs" style={{ color: "var(--gris-suave)" }}>{progress.percent}%</span>
          )}
        </div>
        {progress.percent !== null && (
          <div style={{ height: 6, borderRadius: 999, background: "var(--gris-linea)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${progress.percent}%`, background: "var(--lavanda)" }} />
          </div>
        )}
        {repeat && (
          <p className="font-body text-xs" style={{ marginTop: 6, color: "var(--gris-suave)" }}>{repeat}</p>
        )}
      </div>
    </div>
  );
}
