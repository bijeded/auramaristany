import { longDateLabel } from "@/lib/admin/date-helpers";
import { mexicoDay } from "@/lib/calendar-day";
import { deriveCancellationState } from "@/lib/portal/cancellation";
import type { SubscriptionStatus } from "@/lib/supabase/types";
import { WEEK_WINDOW_DAYS } from "./access";

/**
 * Por qué el calendario "Semana" trae menos días de los normales, o `null` si están todos. A quien
 * no va a renovar se le dice cuándo termina: hablarle de su renovación sería falso.
 */
export function weekNote(
  dayCount: number,
  subscription: {
    status: SubscriptionStatus;
    cancel_at_period_end: boolean;
    completed_at: string | null;
    current_period_end: string | null;
  }
): string | null {
  if (dayCount >= WEEK_WINDOW_DAYS) return null;

  const state = deriveCancellationState({
    status: subscription.status,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    completedAt: subscription.completed_at,
    currentPeriodEnd: subscription.current_period_end,
  });

  if (state.kind === "eligible") return "Tu próxima semana se activa con tu renovación.";
  if ((state.kind !== "grace" && state.kind !== "completing") || !state.endsAt) return null;

  const subject = state.kind === "grace" ? "Tu acceso" : "Tu último mes";
  return `${subject} termina el ${longDateLabel(mexicoDay(state.endsAt))}.`;
}
