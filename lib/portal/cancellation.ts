import type { CancellationReason, SubscriptionStatus } from "@/lib/supabase/types";

const REASON_LABELS: Record<CancellationReason, string> = {
  precio_muy_caro: "Precio muy caro",
  no_tengo_tiempo: "No tengo tiempo",
  no_logre_objetivo: "No logré el objetivo",
  no_veo_resultados: "No veo resultados",
  encontre_otra_opcion: "Encontré otra opción",
  otro: "Otro",
  prefiero_no_decir: "Prefiero no decir",
  pago_fallido: "Pago fallido",
};

// keep: la tabla se tipa contra la unión (un motivo nuevo exige etiqueta), pero la búsqueda
// recibe valores de la base y tiene que poder fallar.
const REASON_LABEL_LOOKUP = REASON_LABELS as Record<string, string>;

/**
 * Etiqueta legible de un motivo de baja; única tabla (regla 8). Recibe `string` y cae a la clave
 * cruda si la base tiene un motivo que la unión aún no conoce.
 */
export function cancellationReasonLabel(reason: string): string {
  return REASON_LABEL_LOOKUP[reason] ?? reason;
}

/** Reasons whose row carries a free-text `detail`. */
const DETAIL_REASONS: readonly CancellationReason[] = ["encontre_otra_opcion", "otro"];

export function reasonRequiresDetail(reason: CancellationReason): boolean {
  return DETAIL_REASONS.includes(reason);
}

/**
 * Opciones de la encuesta, en orden. Sin `pago_fallido` (lo pone el sistema) ni `prefiero_no_decir`
 * (lo asigna `cancelSubscription` a quien confirma sin elegir).
 */
export const CLIENT_FACING_REASONS = [
  "precio_muy_caro",
  "no_tengo_tiempo",
  "no_logre_objetivo",
  "no_veo_resultados",
  "encontre_otra_opcion",
  "otro",
] as const satisfies readonly CancellationReason[];

/** Las opciones del modal, derivadas de `CLIENT_FACING_REASONS` igual que el `z.enum` del action (regla 8). */
export const CANCELLATION_REASON_OPTIONS: ReadonlyArray<{ value: CancellationReason; label: string }> =
  CLIENT_FACING_REASONS.map((value) => ({ value, label: REASON_LABELS[value] }));

export const ELIGIBLE_STATUSES: readonly SubscriptionStatus[] = ["active", "trialing", "past_due"];

/**
 * ¿Está programado el final de esta suscripción? Hacen falta `completed_at` Y `cancel_at_period_end`:
 * hay filas viejas con `completed_at` y sin cancelación en Stripe.
 */
export function isCompletionScheduled(row: {
  completedAt?: string | null;
  cancelAtPeriodEnd?: boolean | null;
}): boolean {
  return !!row.completedAt && row.cancelAtPeriodEnd === true;
}

export type CancellationState =
  | { kind: "eligible" }
  | { kind: "grace"; endsAt: string | null }
  /** Último mes ya pagado: la completion está programada, aún hay contenido. */
  | { kind: "completing"; endsAt: string | null }
  | { kind: "completed"; endsAt: string | null }
  | { kind: "none" };

/** How the SubscriptionCard presents cancellation, from status + cancel_at_period_end. */
export function deriveCancellationState(input: {
  status: SubscriptionStatus;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd?: string | null;
  /** Sellado cuando la completion queda PROGRAMADA, un mes antes del estado. */
  completedAt?: string | null;
}): CancellationState {
  // `completing` (último mes pagado) y `completed` traen la bandera puesta, pero no son la ventana de
  // gracia: ofrecer Reactivar cobraría un mes 7 que no existe.
  if (input.status === "completed") {
    return { kind: "completed", endsAt: input.currentPeriodEnd ?? null };
  }
  // Las dos señales: `completed_at` solo no prueba que haya cancelación.
  if (isCompletionScheduled(input)) {
    return { kind: "completing", endsAt: input.currentPeriodEnd ?? null };
  }

  if (input.cancelAtPeriodEnd && ELIGIBLE_STATUSES.includes(input.status)) {
    return { kind: "grace", endsAt: input.currentPeriodEnd ?? null };
  }
  if (ELIGIBLE_STATUSES.includes(input.status)) return { kind: "eligible" };
  return { kind: "none" };
}

/**
 * ¿Terminó en baja? No unificar con `deriveCancellationState`, que responde qué puede hacer una
 * suscripción viva; ésta, cómo terminó. `completed` nunca cuenta como baja (ADR 0003).
 */
export function isChurned(status: SubscriptionStatus): boolean {
  return status === "canceled";
}
