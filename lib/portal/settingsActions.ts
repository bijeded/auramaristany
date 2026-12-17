"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { validatePhone } from "@/lib/auth/phone";
import { stripe } from "@/lib/stripe";
import { sanitizePlainText } from "@/lib/admin/sanitize-html";
import { CLIENT_FACING_REASONS, ELIGIBLE_STATUSES, reasonRequiresDetail, isCompletionScheduled } from "@/lib/portal/cancellation";
import { createClient as createStatelessClient } from "@supabase/supabase-js";

export type ActionResult = { ok: true } | { ok: false; error: string };

const GENERIC_ERROR = "No se pudo guardar. Intenta más tarde.";

const cancelInputSchema = z.object({
  // Derivado de `CLIENT_FACING_REASONS` (regla 8).
  reason: z.enum(CLIENT_FACING_REASONS).optional(),
  detail: z.string().max(200).optional(),
});

type OwnedSub = {
  id: string;
  stripe_subscription_id: string;
  status: string;
  completed_at: string | null;
  cancel_at_period_end: boolean | null;
};

/** The caller's cancelable subscription, from getUser(); never a client-sent id. */
async function getOwnedCancelableSub(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<OwnedSub | null> {
  const { data } = await supabase
    .from("subscriptions")
    .select("id, stripe_subscription_id, status, completed_at, cancel_at_period_end")
    .eq("profile_id", userId)
    .in("status", ELIGIBLE_STATUSES)
    .order("enrollment_date", { ascending: false });

  // No se filtra en SQL por `completed_at`, que solo no prueba que el final esté programado.
  const rows = (data as OwnedSub[] | null) ?? [];
  // Se prefiere la que no termina; si no hay otra se devuelve igual, para que las guardas digan por qué no.
  const usable = rows.find(
    (r) => !isCompletionScheduled({ completedAt: r.completed_at, cancelAtPeriodEnd: r.cancel_at_period_end })
  );
  return usable ?? rows[0] ?? null;
}

export async function cancelSubscription(input: { reason?: string; detail?: string }): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: GENERIC_ERROR };

  const parsed = cancelInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: GENERIC_ERROR };
  const { reason, detail: rawDetail } = parsed.data;

  // Only the two free-text reasons keep a detail; sanitize + re-check length.
  let detail: string | null = null;
  if (reason && reasonRequiresDetail(reason) && rawDetail) {
    const clean = sanitizePlainText(rawDetail);
    if (clean.length > 200) return { ok: false, error: GENERIC_ERROR };
    detail = clean.length > 0 ? clean : null;
  }

  const sub = await getOwnedCancelableSub(supabase, user.id);
  if (!sub) return { ok: false, error: "No tienes una suscripción activa que cancelar." };

  // Una suscripción que ya termina no se cancela: sólo falsearía una encuesta de baja.
  if (isCompletionScheduled({ completedAt: sub.completed_at, cancelAtPeriodEnd: sub.cancel_at_period_end })) {
    return { ok: false, error: "Tu programa ya está por terminar; no hay nada que cancelar." };
  }

  // Cancel in Stripe first — it is the primary action and the source of truth.
  try {
    await stripe.subscriptions.update(sub.stripe_subscription_id, { cancel_at_period_end: true });
  } catch (err) {
    console.error("[cancelSubscription] stripe", err);
    return { ok: false, error: GENERIC_ERROR };
  }

  // Optimistic local mirror; handleSubscriptionUpdated remains the source of truth.
  await supabase.from("subscriptions").update({ cancel_at_period_end: true }).eq("id", sub.id);

  // Encuesta best-effort: su fallo no deshace la cancelación. Se pierde en silencio si el motivo no
  // está en el CHECK, así que la migración de un motivo nuevo va siempre antes que el código.
  // Sin motivo se guarda `prefiero_no_decir`, no "otro".
  const { error: insertError } = await supabase.from("cancellation_surveys").insert({
    profile_id: user.id,
    subscription_id: sub.id,
    reason: reason ?? "prefiero_no_decir",
    detail,
    source: "voluntary",
  });
  if (insertError) console.error("[cancelSubscription] survey insert", insertError);

  revalidatePath("/portal/settings");
  return { ok: true };
}

export async function reactivateSubscription(): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: GENERIC_ERROR };

  const sub = await getOwnedCancelableSub(supabase, user.id);
  if (!sub) return { ok: false, error: GENERIC_ERROR };

  // Con el final programado no se reactiva (cobraría un mes 7). La pantalla no ofrece el botón, pero la acción es invocable.
  if (isCompletionScheduled({ completedAt: sub.completed_at, cancelAtPeriodEnd: sub.cancel_at_period_end })) {
    return { ok: false, error: "Tu programa ya terminó y no se puede reactivar." };
  }

  try {
    await stripe.subscriptions.update(sub.stripe_subscription_id, { cancel_at_period_end: false });
  } catch (err) {
    console.error("[reactivateSubscription] stripe", err);
    return { ok: false, error: GENERIC_ERROR };
  }

  await supabase.from("subscriptions").update({ cancel_at_period_end: false }).eq("id", sub.id);

  // Delete the latest voluntary survey row for this subscription. RLS scopes the
  // delete to the owner's own voluntary rows, so a pago_fallido row is never touched.
  const { data: latest } = await supabase
    .from("cancellation_surveys")
    .select("id")
    .eq("subscription_id", sub.id)
    .eq("source", "voluntary")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest) await supabase.from("cancellation_surveys").delete().eq("id", (latest as { id: string }).id);

  revalidatePath("/portal/settings");
  return { ok: true };
}

export async function updateAccount(input: { fullName: string; phone: string }): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: GENERIC_ERROR };

  const fullName = input.fullName.trim();
  if (fullName.length === 0) return { ok: false, error: "Ingresa tu nombre." };
  if (fullName.length > 120) return { ok: false, error: "El nombre es demasiado largo." };

  const phoneCheck = validatePhone(input.phone);
  if (!phoneCheck.ok) return { ok: false, error: phoneCheck.error! };

  const { error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, phone: phoneCheck.normalized })
    .eq("id", user.id);

  if (error) {
    console.error("[updateAccount]", error);
    return { ok: false, error: GENERIC_ERROR };
  }

  revalidatePath("/portal/settings");
  revalidatePath("/portal", "layout");
  return { ok: true };
}

export async function updatePassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !user.email) return { ok: false, error: GENERIC_ERROR };

  if (input.newPassword.length < 8) return { ok: false, error: "La nueva contraseña debe tener al menos 8 caracteres." };
  if (input.newPassword !== input.confirmPassword) return { ok: false, error: "Las contraseñas no coinciden." };
  if (input.newPassword === input.currentPassword) return { ok: false, error: "La nueva contraseña debe ser distinta a la actual." };

  // Verifica la contraseña actual con un cliente SIN cookies (no toca la sesión activa).
  const stateless = createStatelessClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { error: signInError } = await stateless.auth.signInWithPassword({
    email: user.email,
    password: input.currentPassword,
  });
  if (signInError) return { ok: false, error: "La contraseña actual es incorrecta." };

  const { error: updateError } = await supabase.auth.updateUser({ password: input.newPassword });
  if (updateError) {
    console.error("[updatePassword]", updateError);
    return { ok: false, error: GENERIC_ERROR };
  }
  return { ok: true };
}
