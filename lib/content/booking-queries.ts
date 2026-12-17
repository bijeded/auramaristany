import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { BookingStatus } from "@/lib/supabase/types";
import {
  escapeLikePattern,
  hasFutureCall,
  nextScheduledDate,
  type BookingLike,
} from "./booking-helpers";
import { serverNow } from "./server-today";

export interface BookingState {
  hasFutureCall: boolean;
  nextCallDate: string | null; // ISO — sólo cuando hasFutureCall
}

/** Estado de reserva para el bloque "agendar" y /portal/booking. */
export async function getBookingState(userId: string): Promise<BookingState> {
  const now = serverNow();
  const bookings = await getUserBookings(userId);
  return {
    hasFutureCall: hasFutureCall(bookings, now),
    nextCallDate: nextScheduledDate(bookings, now),
  };
}

/** Reservas del usuario vía RLS (owner-select): un `userId` ajeno no devuelve filas. Nunca service-role aquí. */
export async function getUserBookings(userId: string): Promise<BookingLike[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("scheduled_at, status")
    .eq("profile_id", userId);
  if (error) {
    console.error("[booking-queries] getUserBookings:", error.message);
    return [];
  }
  return (data ?? []) as BookingLike[];
}

/**
 * El profile_id del email de Calendly (service-role), o null: el webhook confirma sin escribir.
 * ⚠ El email viene de terceros: se escapa antes de `ilike` (regla 5).
 */
export async function getProfileIdByEmail(email: string): Promise<string | null> {
  const supabase = createServiceClient();
  const escaped = escapeLikePattern(email);
  const { data } = await supabase
    .from("profiles")
    .select("id")
    .ilike("email", escaped)
    .maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

/**
 * Upsert idempotente de una reserva (Calendly reentrega eventos), con service-role.
 * ⚠ Sólo tras verificar la firma. La cancelación va por `markBookingCanceled`, así una fila cancelada es terminal.
 */
export async function upsertBookingFromWebhook(params: {
  profileId: string;
  calendlyInviteeUri: string;
  calendlyEventUri: string | null;
  scheduledAt: string;
}): Promise<void> {
  const supabase = createServiceClient();
  await supabase.from("bookings").upsert(
    {
      profile_id: params.profileId,
      calendly_invitee_uri: params.calendlyInviteeUri,
      calendly_event_uri: params.calendlyEventUri,
      scheduled_at: params.scheduledAt,
      status: "active",
    },
    { onConflict: "calendly_invitee_uri" }
  );
}

/**
 * Marca una reserva como cancelada. Sólo update: idempotente y sin crear filas si no hubo alta.
 * ⚠ Sólo tras verificar la firma.
 */
export async function markBookingCanceled(calendlyInviteeUri: string): Promise<void> {
  const supabase = createServiceClient();
  await supabase
    .from("bookings")
    .update({ status: "canceled" satisfies BookingStatus })
    .eq("calendly_invitee_uri", calendlyInviteeUri);
}
