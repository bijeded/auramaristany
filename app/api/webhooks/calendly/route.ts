import { NextRequest, NextResponse } from "next/server";
import {
  verifyCalendlySignature,
  parseCalendlyEvent,
} from "@/lib/webhooks/calendly-verify";
import {
  getProfileIdByEmail,
  cancelBooking,
  createBookingFromWebhook,
  recordCanceledBooking,
} from "@/lib/content/booking-queries";

// Webhook de Calendly → ledger `bookings`. El matcher del proxy excluye /api/webhooks.
export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get("calendly-webhook-signature");
  const signingKey = process.env.CALENDLY_WEBHOOK_SIGNING_KEY;

  if (!signingKey) {
    console.error("[calendly] CALENDLY_WEBHOOK_SIGNING_KEY not set");
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }

  if (!verifyCalendlySignature(signature, body, signingKey)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    const event = parseCalendlyEvent(body);
    // Evento no soportado o payload incompleto → ack sin escribir.
    if (!event) {
      return NextResponse.json({ received: true });
    }

    const canceled = event.eventType === "invitee.canceled";
    if (canceled && (await cancelBooking(event.inviteeUri))) {
      return NextResponse.json({ received: true });
    }

    const profileId = await getProfileIdByEmail(event.email);
    // Email sin perfil: ack sin escribir.
    if (!profileId) {
      return NextResponse.json({ received: true });
    }

    const booking = {
      profileId,
      calendlyInviteeUri: event.inviteeUri,
      calendlyEventUri: event.eventUri,
      scheduledAt: event.scheduledAt,
    };
    await (canceled ? recordCanceledBooking(booking) : createBookingFromWebhook(booking));
  } catch (err) {
    // Sólo el mensaje: el objeto de error podría incluir el email.
    console.error("[calendly] Handler error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
