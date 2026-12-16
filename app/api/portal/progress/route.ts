import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { upsertProgressLog, getAccessSubscriptionId } from "@/lib/content/queries";
import { isAcceptedLogDate } from "@/lib/content/log-date";
import { serverToday } from "@/lib/content/server-today";
import { uuidLike } from "@/lib/validation/uuid-like";

// Un subscriptionId en el body se IGNORA deliberadamente (EDGE-5): se deriva del server.
const bodySchema = z.object({
  dayId: uuidLike,
  // La fecha en la que se abrió el formulario, no la del guardado.
  logDate: z.iso.date(),
  exercisesDone: z.record(z.string(), z.unknown()),
  generalNotes: z.string(),
  completed: z.boolean(),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid fields" }, { status: 400 });
  }
  const { dayId, logDate, exercisesDone, generalNotes, completed } = parsed.data;

  // ⚠ El mismo "hoy" que `effectiveDate` en getTodayContent: si no salieran de
  // la misma función, se rechazarían guardados válidos.
  const today = serverToday();
  if (!isAcceptedLogDate(logDate, today)) {
    return NextResponse.json({ error: "Form out of date" }, { status: 409 });
  }

  const subscriptionId = await getAccessSubscriptionId(user.id);
  if (!subscriptionId) {
    return NextResponse.json({ error: "No active subscription" }, { status: 400 });
  }

  const result = await upsertProgressLog({
    userId: user.id,
    subscriptionId,
    programDayId: dayId,
    logDate,
    exercisesDone,
    generalNotes,
    completed,
  });

  if (!result) {
    return NextResponse.json({ error: "Save failed" }, { status: 500 });
  }

  return NextResponse.json({
    id: result.id,
    isCurrentDay: logDate === today,
    // Para que el formulario sepa si un registro que reciba ya incluye este guardado.
    savedAt: result.updated_at,
  });
}
