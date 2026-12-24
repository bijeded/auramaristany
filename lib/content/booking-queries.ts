import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { BookingStatus } from "@/lib/supabase/types";
import {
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
 * Un fallo de base se lanza para que Calendly reintente (regla 16). Sólo el código: el mensaje de Postgres
 * puede traer el email.
 */
function bookingFailure(step: string, error: { code?: string }): Error {
  return new Error(`${step} failed (${error.code ?? "unknown"})`);
}

/**
 * El profile_id del email de Calendly (service-role), o null: el webhook confirma sin escribir.
 * ⚠ El email viene de terceros: `.eq` y no `ilike` (regla 5). Supabase Auth guarda los emails en minúsculas.
 */
export async function getProfileIdByEmail(email: string): Promise<string | null> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", email.toLowerCase())
    .maybeSingle();
  if (error) throw bookingFailure("profile lookup", error);
  return data?.id ?? null;
}

interface WebhookBooking {
  profileId: string;
  calendlyInviteeUri: string;
  calendlyEventUri: string | null;
  scheduledAt: string;
}

const toBookingRow = (b: WebhookBooking, status: BookingStatus) => ({
  profile_id: b.profileId,
  calendly_invitee_uri: b.calendlyInviteeUri,
  calendly_event_uri: b.calendlyEventUri,
  scheduled_at: b.scheduledAt,
  status,
});

/**
 * Alta de una reserva, con service-role. Si la fila ya existe no la toca: así una entrega repetida es inocua y
 * una cancelación es terminal aunque el alta llegue después (ADR 0001).
 * ⚠ Sólo tras verificar la firma.
 */
export async function createBookingFromWebhook(booking: WebhookBooking): Promise<void> {
  const supabase = createServiceClient();
  const { error } = await supabase
    .from("bookings")
    .upsert(toBookingRow(booking, "active"), { onConflict: "calendly_invitee_uri", ignoreDuplicates: true });
  if (error) throw bookingFailure("booking insert", error);
}

/**
 * Cancela la reserva. `false` si no existe.
 * ⚠ Sólo tras verificar la firma.
 */
export async function cancelBooking(calendlyInviteeUri: string): Promise<boolean> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("bookings")
    .update({ status: "canceled" satisfies BookingStatus })
    .eq("calendly_invitee_uri", calendlyInviteeUri)
    .select("id");
  if (error) throw bookingFailure("booking cancel", error);
  return data.length > 0;
}

/**
 * Registra ya cancelada una reserva cuya alta no se guardó, para que el alta reintentada no la active.
 * Aquí sí actualiza si la fila apareció entretanto.
 * ⚠ Sólo tras verificar la firma.
 */
export async function recordCanceledBooking(booking: WebhookBooking): Promise<void> {
  const supabase = createServiceClient();
  const { error } = await supabase
    .from("bookings")
    .upsert(toBookingRow(booking, "canceled"), { onConflict: "calendly_invitee_uri" });
  if (error) throw bookingFailure("booking cancel insert", error);
}
