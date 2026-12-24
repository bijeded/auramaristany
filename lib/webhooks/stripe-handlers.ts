import type Stripe from "stripe";
import { createServiceClient } from "@/lib/supabase/service";
import { mexicoDay } from "@/lib/calendar-day";
import { stripe } from "@/lib/stripe";
import {
  advanceLadderPosition,
  resolveContentPosition,
  type LadderPosition,
} from "@/lib/content/ladder";
import { firstOrdinal, type CurriculumEntry } from "@/lib/content/curriculum";
import { isCompletionScheduled } from "@/lib/portal/cancellation";
import type { SubscriptionStatus } from "@/lib/supabase/types";
import {
  sendWelcomeEmail,
  sendPaymentFailedEmail,
  sendSubscriptionEndedEmail,
} from "@/lib/email/send";

// Stripe API 2026+ puts the billing period on subscription items.
type ItemPeriod = { current_period_start?: number; current_period_end?: number };

function readPeriod(subscription: Stripe.Subscription) {
  // keep: the SDK's SubscriptionItem type doesn't expose current_period_*.
  const item = subscription.items.data[0] as ItemPeriod | undefined;
  return {
    current_period_start: item?.current_period_start
      ? new Date(item.current_period_start * 1000).toISOString()
      : new Date().toISOString(),
    current_period_end: item?.current_period_end
      ? new Date(item.current_period_end * 1000).toISOString()
      : null,
  };
}

export function computeMonthsUpdate(
  currentMonthsElapsed: number,
  billingModel: string,
  durationMonths: number | null
): { newMonthsElapsed: number; shouldComplete: boolean } {
  const newMonthsElapsed = currentMonthsElapsed + 1;
  const shouldComplete =
    billingModel === "fixed_term_monthly" &&
    durationMonths !== null &&
    newMonthsElapsed >= durationMonths;
  return { newMonthsElapsed, shouldComplete };
}

/** La fila de `invoices` de una factura de Stripe; la usan el primer registro y la renovación. */
export function invoiceRecord(invoice: Stripe.Invoice) {
  return {
    stripe_invoice_id: invoice.id,
    amount_paid: invoice.amount_paid / 100,
    currency: invoice.currency,
    status: invoice.status ?? "paid",
    invoice_date: mexicoDay(new Date(invoice.created * 1000)),
  };
}

type ServiceClient = ReturnType<typeof createServiceClient>;

const UNIQUE_VIOLATION = "23505";

/**
 * Nuestro id para una suscripción de Stripe, o `null`. Lanza si no se pudo leer: sólo "no existe"
 * se contesta con 200.
 */
async function readSubscriptionId(
  supabase: ServiceClient,
  stripeSubscriptionId: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from("subscriptions")
    .select("id")
    .eq("stripe_subscription_id", stripeSubscriptionId)
    .maybeSingle();
  if (error) {
    console.error("[webhook] subscription read error:", stripeSubscriptionId, error);
    throw new Error(`subscription read failed: ${error.message}`);
  }
  return data?.id ?? null;
}

/** A quién se le escribe. Lanza si no se pudo leer: tomarlo por "sin contacto" perdería el correo. */
async function getProfileContact(supabase: ServiceClient, profileId: string): Promise<{ email: string; name: string } | null> {
  const { data, error } = await supabase.from("profiles").select("email, full_name").eq("id", profileId).maybeSingle();
  if (error) {
    console.error("[webhook] profile read error:", profileId, error);
    throw new Error(`profile read failed: ${error.message}`);
  }
  if (!data?.email) return null;
  return { email: data.email, name: data.full_name ?? "" };
}

export async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const supabase = createServiceClient();
  const { supabase_user_id, variant_id } = session.metadata ?? {};

  if (!supabase_user_id || !variant_id) {
    console.error("[webhook] checkout.session.completed: missing metadata", session.metadata);
    return;
  }

  const stripeSubscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : (session.subscription as Stripe.Subscription | null)?.id ?? null;

  const stripeCustomerId =
    typeof session.customer === "string"
      ? session.customer
      : (session.customer as Stripe.Customer | Stripe.DeletedCustomer | null)?.id ?? null;

  if (!stripeSubscriptionId || !stripeCustomerId) {
    console.error("[webhook] checkout.session.completed: missing subscription or customer", session.id);
    return;
  }

  // El periodo está en los items: se pide la suscripción con `latest_invoice` expandido.
  let subscription: Stripe.Subscription;
  try {
    subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId, {
      expand: ["latest_invoice"],
    });
  } catch (err) {
    console.error("[stripe-handlers] subscriptions.retrieve failed", err);
    throw err;
  }
  const { current_period_start, current_period_end } = readPeriod(subscription);

  // Puntero inicial: la variante comprada, en la primera posición existente de su currículo.
  const curricula = await readCurriculum(supabase, [variant_id]);
  const startOrdinal = firstOrdinal(curricula.get(variant_id) ?? []);
  if (startOrdinal === null) {
    console.error(
      "[webhook] la variante comprada no tiene currículo; puntero en 1",
      variant_id
    );
  }

  // Antes de insertar, por si falla: después, el reintento entra por "ya existe"
  // y no manda nada.
  const contact = await getProfileContact(supabase, supabase_user_id);

  const { data: inserted, error } = await supabase
    .from("subscriptions")
    .insert({
      profile_id: supabase_user_id,
      program_variant_id: variant_id,
      content_variant_id: variant_id,
      content_ordinal: startOrdinal ?? 1,
      content_loops: 0,
      stripe_subscription_id: stripeSubscriptionId,
      stripe_customer_id: stripeCustomerId,
      // El estado actual de Stripe, no uno fijo: en un reintento pueden haber pasado horas.
      // keep: mismo mapeo que en syncSubscription.
      status: subscription.status as SubscriptionStatus,
      cancel_at_period_end: subscription.cancel_at_period_end,
      months_elapsed: 1,
      // El día en que empezó, no el día en que se procesa el evento.
      enrollment_date: mexicoDay(new Date(subscription.start_date * 1000)),
      current_period_start,
      current_period_end,
    })
    .select("id")
    .single();

  let subscriptionDbId = inserted?.id;

  if (error) {
    // Ya pagó: el único duplicado posible es `stripe_subscription_id`, así que la fila ya existe.
    if (error.code !== UNIQUE_VIOLATION) {
      console.error("[webhook] subscription insert error:", error);
      throw new Error(`subscription insert failed: ${error.message}`);
    }
    subscriptionDbId = (await readSubscriptionId(supabase, stripeSubscriptionId)) ?? undefined;
  } else if (contact && subscription.status !== "canceled") {
    // Antes de registrar el pago: si el registro falla, el reintento entra por "ya existe" y no lo mandaría.
    await sendWelcomeEmail({ to: contact.email, name: contact.name });
  }

  // El primer invoice se registra aquí: `invoice.paid` suele llegar antes y aún no encuentra la fila.
  // Sólo el primero: una renovación registrada aquí no se contaría nunca.
  const latest = subscription.latest_invoice;
  if (
    latest &&
    typeof latest === "object" &&
    latest.status === "paid" &&
    latest.billing_reason === "subscription_create"
  ) {
    await recordInvoice(latest as Stripe.Invoice, subscriptionDbId);
  }
}

function getSubscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
  // In Stripe API 2026+, subscription is under parent.subscription_details.subscription
  const parent = invoice.parent as Stripe.Invoice.Parent | null;
  if (!parent || parent.type !== "subscription_details") return null;
  const sub = parent.subscription_details?.subscription;
  if (!sub) return null;
  return typeof sub === "string" ? sub : (sub as Stripe.Subscription).id;
}

export async function handleInvoicePaid(invoice: Stripe.Invoice) {
  // Primer invoice: red de seguridad por si la suscripción ya existe. Normalmente lo registra el
  // checkout, así que no encontrarla aquí es lo esperado.
  if (invoice.billing_reason === "subscription_create") {
    const subscriptionId = getSubscriptionIdFromInvoice(invoice);
    if (!subscriptionId) {
      console.error("[webhook] invoice.paid (create): no subscription id", invoice.id);
      return;
    }
    const supabase = createServiceClient();
    const subscriptionDbId = await readSubscriptionId(supabase, subscriptionId);
    if (subscriptionDbId) await recordInvoice(invoice, subscriptionDbId);
    return;
  }

  const subscriptionId = getSubscriptionIdFromInvoice(invoice);
  if (!subscriptionId) {
    console.error("[webhook] invoice.paid: could not determine subscription id", invoice.id);
    return;
  }

  const supabase = createServiceClient();

  const { data: rawSub, error } = await supabase
    .from("subscriptions")
    .select(
      "id, months_elapsed, completed_at, content_variant_id, content_ordinal, content_loops, program_variant_id, program_variants!program_variant_id(programs(billing_model, duration_months))"
    )
    .eq("stripe_subscription_id", subscriptionId)
    .maybeSingle();

  if (error) {
    // No es "no existe": es un mes pagado que todavía no se puede contar.
    console.error("[webhook] invoice.paid: subscription read error", subscriptionId, error);
    throw new Error(`subscription read failed: ${error.message}`);
  }
  if (!rawSub) {
    console.error("[webhook] invoice.paid: subscription not found", subscriptionId);
    return;
  }

  // keep: subscriptions JOIN program_variants JOIN programs — nested join shape not inferred by SDK.
  type SubWithVariant = {
    id: string;
    months_elapsed: number;
    completed_at?: string | null;
    content_variant_id: string | null;
    content_ordinal: number;
    content_loops: number;
    program_variant_id: string | null;
    program_variants: { programs: { billing_model: string; duration_months: number | null } | null } | null;
  };
  const sub = rawSub as SubWithVariant;

  // ¿Ya está registrada? Una repetida contaría como mes nuevo y podría terminar el plan antes.
  // Va después de leer la suscripción: en el otro orden, una copia paralela podría avanzar entre ambas lecturas.
  const { data: recorded, error: lookupError } = await supabase
    .from("invoices")
    .select("id")
    .eq("stripe_invoice_id", invoice.id)
    .maybeSingle();

  if (lookupError) {
    // Sin saberlo no se sigue: darla por nueva podría terminar un plan antes de
    // tiempo, y darla por registrada perdería un mes pagado. Stripe reintenta.
    console.error("[webhook] invoice.paid: no se pudo comprobar la factura", invoice.id, lookupError);
    throw new Error(`invoice lookup failed: ${lookupError.message}`);
  }
  if (recorded) return;

  const program = sub.program_variants?.programs;
  const { newMonthsElapsed, shouldComplete } = computeMonthsUpdate(
    sub.months_elapsed,
    program?.billing_model ?? "rolling_monthly",
    program?.duration_months ?? null
  );

  // Se calcula antes de hablar con Stripe: un fallo de lectura no deja el fin programado sin `completed_at`.
  const position = await nextContentPosition(supabase, sub, {
    billing_model: program?.billing_model ?? "rolling_monthly",
    duration_months: program?.duration_months ?? null,
  });

  // Fin de un plazo fijo: sin esto se cobrarían los meses 7, 8… `cancel_at_period_end` porque el mes 6
  // ya está pagado. Va antes de registrar la factura (regla 16), y sólo si no está ya programada:
  // contra una suscripción cancelada, Stripe devolvería 400 en cada reintento.
  const alreadyScheduled = !!(sub as SubWithVariant & { completed_at?: string | null }).completed_at;
  if (shouldComplete && !alreadyScheduled) {
    try {
      await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });
    } catch (err) {
      console.error("[webhook] no se pudo programar el fin del plazo fijo", err);
      throw err;
    }
  }

  // Registra la factura y avanza en una sola transacción (migración 023): si el avance falla, la
  // factura tampoco queda y Stripe reintenta. `false` = otra copia ya la registró.
  // No se pasan `program_variant_id` (lo comprado) ni `status` (lo escribe el borrado al terminar el periodo).
  const record = invoiceRecord(invoice);
  // keep: rpc tipado en el CLIENTE, no en el método — `Functions` de types.ts
  // se queda vacío (regla 10) y sacar `supabase.rpc` lo desligaría de `this`.
  const client = supabase as unknown as {
    rpc: (
      fn: string,
      args: Record<string, string | number | boolean | null>
    ) => Promise<{ data: boolean | null; error: { message: string } | null }>;
  };
  const { error: advanceError } = await client.rpc(
    "record_invoice_and_advance",
    {
      p_subscription_id: sub.id,
      p_stripe_invoice_id: record.stripe_invoice_id,
      p_amount_paid: record.amount_paid,
      p_currency: record.currency,
      p_status: record.status,
      p_invoice_date: record.invoice_date,
      p_expected_months_elapsed: sub.months_elapsed,
      p_expected_content_ordinal: sub.content_ordinal,
      p_months_elapsed: newMonthsElapsed,
      p_complete: shouldComplete,
      p_content_variant_id: position?.variantId ?? null,
      p_content_ordinal: position?.ordinal ?? null,
      p_content_loops: position?.loops ?? null,
    }
  );

  if (advanceError) {
    console.error("[webhook] invoice.paid: registro y avance no aplicados", sub.id, invoice.id, advanceError);
    throw new Error(`record_invoice_and_advance failed: ${advanceError.message}`);
  }
}

/** Registra el primer invoice (checkout y red de seguridad). Las renovaciones van por `record_invoice_and_advance`. */
async function recordInvoice(
  invoice: Stripe.Invoice,
  subscriptionDbId?: string
): Promise<void> {
  if (!subscriptionDbId) return;
  const supabase = createServiceClient();
  // Idempotente: checkout e invoice.paid pueden registrar el mismo primer invoice.
  const { error } = await supabase
    .from("invoices")
    .upsert(
      { subscription_id: subscriptionDbId, ...invoiceRecord(invoice) },
      { onConflict: "stripe_invoice_id", ignoreDuplicates: true }
    );

  if (error) {
    // Se relanza: Stripe reintenta, y el upsert es idempotente.
    console.error("[webhook] invoice upsert error:", error);
    throw new Error(`invoice upsert failed: ${error.message}`);
  }
}

/**
 * El currículo de una variante, tal como está ahora. No filtra `published`: una serie sin publicar
 * es edición en curso, y saltarla dejaría atrás a la cliente. Lanza si no se pudo leer: vacío
 * congelaría la posición.
 */
async function readCurriculum(
  supabase: ServiceClient,
  variantIds: string[]
): Promise<Map<string, CurriculumEntry[]>> {
  const byVariant = new Map<string, CurriculumEntry[]>();
  const { data, error } = await supabase
    .from("variant_series_map")
    .select("program_variant_id, series_id, ordinal")
    .in("program_variant_id", variantIds);

  if (error) {
    console.error("[webhook] curriculum read error:", error);
    throw new Error(`curriculum read failed: ${error.message}`);
  }
  type MapRow = { program_variant_id: string; series_id: string; ordinal: number };
  for (const row of (data ?? []) as MapRow[]) {
    const entries = byVariant.get(row.program_variant_id) ?? [];
    entries.push({ ordinal: row.ordinal, series_id: row.series_id });
    byVariant.set(row.program_variant_id, entries);
  }
  return byVariant;
}

/**
 * La posición tras cobrar un mes, con el currículo leído ahora. `null` sin puntero ni variante.
 * Lanza si algo no se pudo leer.
 */
async function nextContentPosition(
  supabase: ServiceClient,
  sub: {
    content_variant_id: string | null;
    content_ordinal: number;
    content_loops: number;
    program_variant_id: string | null;
    months_elapsed: number;
  },
  program: { billing_model: string; duration_months: number | null }
): Promise<LadderPosition | null> {
  const current = resolveContentPosition(sub);
  if (!current) return null;

  const { data: variantRow, error: variantError } = await supabase
    .from("program_variants")
    .select("id, ladder_next_variant_id")
    .eq("id", current.variantId)
    .maybeSingle();

  if (variantError) {
    console.error("[webhook] ladder read error:", variantError);
    throw new Error(`ladder read failed: ${variantError.message}`);
  }
  const nextVariantId =
    (variantRow as { ladder_next_variant_id: string | null } | null)
      ?.ladder_next_variant_id ?? null;

  const curricula = await readCurriculum(
    supabase,
    nextVariantId ? [current.variantId, nextVariantId] : [current.variantId]
  );

  return advanceLadderPosition({
    position: {
      variantId: current.variantId,
      ordinal: current.ordinal,
      loops: sub.content_loops,
    },
    currentRung: curricula.get(current.variantId) ?? [],
    nextRung: nextVariantId
      ? { variantId: nextVariantId, entries: curricula.get(nextVariantId) ?? [] }
      : null,
    billingModel:
      program.billing_model === "fixed_term_monthly"
        ? "fixed_term_monthly"
        : "rolling_monthly",
    durationMonths: program.duration_months,
    // El valor guardado, antes de contar esta factura (la convención de `advanceLadderPosition`).
    monthsElapsed: sub.months_elapsed,
  });
}

type LocalSubscription = {
  id: string;
  profile_id: string;
  status: SubscriptionStatus;
  completed_at: string | null;
  cancel_at_period_end: boolean | null;
};

/**
 * La fila local, leída antes de decidir cómo termina. Devuelve también el error:
 * qué hacer sin la fila lo decide cada handler.
 */
async function readLocalSubscription(
  supabase: ServiceClient,
  stripeSubscriptionId: string
): Promise<{ local: LocalSubscription | null; readError: { message: string } | null }> {
  const { data, error } = await supabase
    .from("subscriptions")
    .select("id, profile_id, status, completed_at, cancel_at_period_end")
    .eq("stripe_subscription_id", stripeSubscriptionId)
    .maybeSingle();
  return { local: (data as LocalSubscription | null) ?? null, readError: error };
}

type SyncedSubscription = { profileId: string; stripeStatus: Stripe.Subscription.Status };

const SYNC_ATTEMPTS = 3;

/**
 * Guarda la suscripción como está ahora en Stripe, no como venía en el evento: un reintento tardío
 * trae datos viejos. Lanza si algo falla; `null` si no existe aquí.
 *
 * Repite si otro evento cambió el estado mientras tanto. Es lo normal en un cobro fallido, que manda
 * `updated` y `payment_failed` a la vez: esperar al reintento de Stripe retrasaría el correo.
 */
async function syncSubscription(
  supabase: ServiceClient,
  stripeSubscriptionId: string
): Promise<SyncedSubscription | null> {
  for (let attempt = 0; attempt < SYNC_ATTEMPTS; attempt++) {
    const result = await trySyncSubscription(supabase, stripeSubscriptionId);
    if (result !== "changed") return result;
  }
  console.error("[webhook] sync: subscription kept changing", stripeSubscriptionId);
  throw new Error(`subscription changed while syncing: ${stripeSubscriptionId}`);
}

async function trySyncSubscription(
  supabase: ServiceClient,
  stripeSubscriptionId: string
): Promise<SyncedSubscription | "changed" | null> {
  // La fila va antes que Stripe: al revés, un final guardado entre las dos lecturas pasaría el filtro de abajo.
  const { local, readError } = await readLocalSubscription(supabase, stripeSubscriptionId);
  if (readError) {
    console.error("[webhook] sync: subscription read error", stripeSubscriptionId, readError);
    throw new Error(`subscription read failed: ${readError.message}`);
  }
  if (!local) return null;

  const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
  const { current_period_start, current_period_end } = readPeriod(subscription);

  // `canceled` puede llegar antes que el borrado: sobre una fila que está terminando no se copia,
  // para no registrar como baja a quien terminó.
  const isCompleted =
    local.status === "completed" ||
    (subscription.status === "canceled" &&
      isCompletionScheduled({
        completedAt: local.completed_at,
        cancelAtPeriodEnd: local.cancel_at_period_end,
      }));

  const { data: saved, error } = await supabase
    .from("subscriptions")
    .update({
      ...(isCompleted
        ? {}
        : {
            // keep: Stripe's status union is wider than ours; the DB stores the value as-is.
            status: subscription.status as SubscriptionStatus,
          }),
      // La bandera no se baja mientras haya `completed_at`: el borrado depende de las dos señales.
      ...(local.completed_at && !subscription.cancel_at_period_end
        ? {}
        : { cancel_at_period_end: subscription.cancel_at_period_end }),
      current_period_start,
      current_period_end,
    })
    .eq("stripe_subscription_id", stripeSubscriptionId)
    // Sólo si nadie cambió el estado mientras tanto: pisar un final devolvería el acceso para siempre.
    .eq("status", local.status)
    .select("id");

  if (error) {
    console.error("[webhook] sync: subscription write error", stripeSubscriptionId, error);
    throw new Error(`subscription write failed: ${error.message}`);
  }
  if (saved.length === 0) return "changed";
  return { profileId: local.profile_id, stripeStatus: subscription.status };
}

export async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
  await syncSubscription(createServiceClient(), subscription.id);
}

export async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const supabase = createServiceClient();

  // Dos finales: con el final programado es `completed`; si no, baja. Sin poder leer la fila se
  // lanza, y Stripe reintenta.
  const { local, readError } = await readLocalSubscription(supabase, subscription.id);
  if (readError) {
    console.error("[webhook] subscription.deleted: read error", subscription.id, readError);
    throw new Error(`subscription.deleted read failed: ${readError.message}`);
  }
  const finished =
    local?.status === "completed" ||
    isCompletionScheduled({
      completedAt: local?.completed_at,
      cancelAtPeriodEnd: local?.cancel_at_period_end,
    });
  const finalStatus = finished ? "completed" : "canceled";

  const { error } = await supabase
    .from("subscriptions")
    .update({ status: finalStatus })
    .eq("stripe_subscription_id", subscription.id);

  // Se relanza: tragado, la fila quedaría `active` con la suscripción ya cancelada en Stripe.
  if (error) {
    console.error("[webhook] subscription.deleted error:", error);
    throw new Error(`subscription.deleted status write failed: ${error.message}`);
  }
  // Quien completó no cuenta como baja, aunque se disputara el último cobro, ni recibe el correo de
  // "terminó", cuyo CTA es Reactivar.
  if (!local || finalStatus === "completed") return;

  // Involuntary cancellation (dunning exhausted). Voluntary ones already have a survey row from the portal.
  const cancelReason = subscription.cancellation_details?.reason;
  if (cancelReason === "payment_failed" || cancelReason === "payment_disputed") {
    await recordInvoluntaryCancellation(supabase, local);
  }

  // El correo va al final: nada después puede fallar y repetirlo.
  const contact = await getProfileContact(supabase, local.profile_id);
  if (contact) await sendSubscriptionEndedEmail({ to: contact.email, name: contact.name });
}

/** El motivo `pago_fallido`, una vez por suscripción aunque el evento se repita. Lanza si algo falla. */
async function recordInvoluntaryCancellation(
  supabase: ServiceClient,
  local: LocalSubscription
): Promise<void> {
  // `limit(1)` y no `maybeSingle()`: con dos filas daría error en todos los reintentos.
  const { data: existing, error: readError } = await supabase
    .from("cancellation_surveys")
    .select("id")
    .eq("subscription_id", local.id)
    .eq("source", "involuntary")
    .limit(1);
  if (readError) {
    console.error("[webhook] pago_fallido survey read error:", local.id, readError);
    throw new Error(`involuntary survey read failed: ${readError.message}`);
  }
  if (existing.length > 0) return;

  const { error } = await supabase.from("cancellation_surveys").insert({
    profile_id: local.profile_id,
    subscription_id: local.id,
    reason: "pago_fallido",
    source: "involuntary",
  });
  if (error) {
    console.error("[webhook] pago_fallido survey insert error:", local.id, error);
    throw new Error(`involuntary survey insert failed: ${error.message}`);
  }
}

/** Estados en los que todavía hay un cobro pendiente. */
const PAYMENT_DUE_STATUSES: readonly SubscriptionStatus[] = ["past_due", "unpaid"];

export async function handlePaymentFailed(invoice: Stripe.Invoice) {
  const subscriptionId = getSubscriptionIdFromInvoice(invoice);
  if (!subscriptionId) {
    console.error("[webhook] invoice.payment_failed: could not determine subscription id", invoice.id);
    return;
  }

  const supabase = createServiceClient();
  const synced = await syncSubscription(supabase, subscriptionId);
  // En un reintento puede haber pagado ya, o haber terminado: "actualiza tu tarjeta" sería falso.
  if (!synced || !PAYMENT_DUE_STATUSES.includes(synced.stripeStatus)) return;

  // El correo va al final: nada después puede fallar y repetirlo.
  const contact = await getProfileContact(supabase, synced.profileId);
  if (contact) await sendPaymentFailedEmail({ to: contact.email, name: contact.name });
}
