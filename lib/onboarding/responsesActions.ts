// lib/onboarding/responsesActions.ts
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { validateResponses, type ActiveQuestion } from "./responses-validation";

const GENERIC_ERROR = "No se pudieron guardar tus respuestas. Intenta más tarde.";

export type SubmitResult = { ok: true } | { ok: false; error: string };

export async function submitOnboarding(
  responses: Record<string, string | string[]>
): Promise<SubmitResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: GENERIC_ERROR };

  // Revalida contra las preguntas ACTIVAS (no se confía en el cliente).
  const { data: qRaw } = await supabase
    .from("onboarding_questions")
    .select("id, is_required")
    .eq("is_active", true);
  const activeQuestions = (qRaw as ActiveQuestion[] | null) ?? [];

  const check = validateResponses(activeQuestions, responses);
  if (!check.ok) return check;

  // profileId SIEMPRE = user.id (se ignora cualquier valor del cliente).
  // `onConflict`: sin él, el upsert resuelve por `id` y un segundo guardado falla
  // (23505). Si el `update` del perfil de abajo falla, reintentar debe funcionar.
  const { error: upsertError } = await supabase.from("onboarding_responses").upsert(
    {
      profile_id: user.id,
      responses: responses as import("@/lib/supabase/types").Json,
      completed_at: new Date().toISOString(),
    },
    { onConflict: "profile_id" }
  );
  if (upsertError) {
    console.error("[submitOnboarding.upsert]", upsertError);
    return { ok: false, error: GENERIC_ERROR };
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ onboarding_completed: true })
    .eq("id", user.id);
  if (updateError) {
    console.error("[submitOnboarding.profile]", updateError);
    return { ok: false, error: GENERIC_ERROR };
  }

  // El navegador puede tener guardado "Hoy → cuestionario" de antes de este
  // momento, y `router.refresh()` no borra redirects guardados: sin esto, la
  // cliente termina el cuestionario y se queda en una página en blanco.
  revalidatePath("/", "layout");
  return { ok: true };
}
