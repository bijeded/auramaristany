import { NextResponse } from "next/server";
import { logAndGeneric } from "@/lib/admin/errors";
import { createServiceClient } from "@/lib/supabase/service";

// Retención de mensajería: borra los mensajes con más de RETENTION_DAYS. Vercel Cron, con service-role.
const RETENTION_DAYS = 180;

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Vercel Cron envía `Authorization: Bearer <CRON_SECRET>`. Sin el secreto correcto, 401.
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const supabase = createServiceClient();

  const { data: oldMsgs, error: selErr } = await supabase
    .from("messages")
    .select("id")
    .lt("created_at", cutoff);
  if (selErr) return NextResponse.json({ error: logAndGeneric("purge-messages.select", selErr) }, { status: 500 });

  const ids = ((oldMsgs ?? []) as { id: string }[]).map((m) => m.id);
  if (ids.length === 0) return NextResponse.json({ purged: 0 });

  // Destinatarias primero: la FK no tiene cascade.
  const { error: rErr } = await supabase.from("message_recipients").delete().in("message_id", ids);
  if (rErr) return NextResponse.json({ error: logAndGeneric("purge-messages.recipients", rErr) }, { status: 500 });

  const { error: mErr } = await supabase.from("messages").delete().in("id", ids);
  if (mErr) return NextResponse.json({ error: logAndGeneric("purge-messages.messages", mErr) }, { status: 500 });

  return NextResponse.json({ purged: ids.length, retentionDays: RETENTION_DAYS });
}
