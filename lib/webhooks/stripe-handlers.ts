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
import {
  sendWelcomeEmail,
  sendPaymentFailedEmail,
  sendSubscriptionEndedEmail,
} from "@/lib/email/send";

// Stripe API 2026+ moved the billing period onto subscription items.
// The SubscriptionItem SDK type may not yet expose these fields, so read them defensively.
type ItemPeriod = { current_period_start?: number; current_period_end?: number };

function readPeriod(subscription: Stripe.Subscription) {
  // keep: Stripe SDK SubscriptionItem type doesn't expose current_period_* in TypeScript
  // definitions (moved to item level in 2026+ API); reading defensively via local interface.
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

// Pure function — testable without DB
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

/**
 * La fila de `invoices` de una factura de Stripe, sin la suscripción. Única
 * traducción: la usan el registro del primer invoice (`recordInvoice`) y el de
 * renovación (`record_invoice_and_advance`).
 */
export function invoiceRecord(invoice: Stripe.Invoice) {
  return {
    stripe_invoice_id: invoice.id,
    amount_paid: invoice.amount_paid / 100,
    currency: invoice.currency,
    status: invoice.status ?? "paid",
    invoice_date: new Date(invoice.created * 1000).toISOString().split("T")[0],
  };
}

type ServiceClient = ReturnType<typeof createServiceClient>;

/** Código de Postgres para una violación de unicidad. */
const UNIQUE_VIOLATION = "23505";

/**
 * El id de nuestra fila para una suscripción de Stripe, o `null` si no existe.
 *
 * Lanza si no se pudo leer: "no existe" y "no lo sé" no son lo mismo, y sólo la
 * primera se puede contestar con un 200.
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

/**
 * A quién se le da la bienvenida. Lanza si no se pudo leer: por "sin contacto",
 * la bienvenida se perdería sin dejar rastro.
 */
async function getProfileContact(supabase: ServiceClient, profileId: string): Promise<{ email: string; name: string } | null> {
  const { data, error } = await supabase.from("profiles").select("email, full_name").eq("id", profileId).maybeSingle();
  if (error) {
    console.error("[webhook] profile read error:", profileId, error);
    throw new Error(`profile read failed: ${error.message}`);
  }
  if (!data?.email) return null;
  return { email: data.email, name: data.full_name ?? "" };
}

async function getContactBySubscription(supabase: ServiceClient, stripeSubscriptionId: string): Promise<{ email: string; name: string } | null> {
  const { data } = await supabase
    .from("subscriptions")
    .select("profiles(email, full_name)")
    .eq("stripe_subscription_id", stripeSubscriptionId)
    .single();
  // keep: subscriptions JOIN profiles — nested join shape not inferred by SDK without Relationships.
  type SubProfile = { profiles: { email: string; full_name: string | null } | null };
  const p = (data as SubProfile | null)?.profiles;
  if (!p?.email) return null;
  return { email: p.email, name: p.full_name ?? "" };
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

  // Stripe API 2026+ exposes the billing period on subscription items, not the
  // Subscription object — retrieve la suscripción para la fecha de periodo y
  // expandir latest_invoice (el primer invoice ya pagado en el checkout).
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

  // Puntero de contenido inicial: la variante que compró, en la primera posición
  // que EXISTE en su currículo (no un 1 fijo). Entrar directo a cualquier nivel
  // es el caso normal —Aura evalúa fuera de la plataforma y manda a la cliente
  // al peldaño que le toca— y no necesita ningún desfase: entrar en Intermedio y
  // llegar a Intermedio son el mismo estado.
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
      // Los de Stripe AHORA, no los de una compra recién hecha: en un reintento
      // pueden haber pasado horas, y los eventos de ese rato no encontraron fila
      // que actualizar. Un `active` fijo le dejaría el acceso para siempre a
      // quien ya se canceló.
      // keep: mismo mapeo que en handleSubscriptionUpdated.
      status: subscription.status as import("@/lib/supabase/types").SubscriptionStatus,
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
    // Ya pagó. Si esto se diera por hecho, Stripe no reenviaría el evento y se
    // quedaría sin acceso para siempre. La única violación de unicidad posible
    // es la de `stripe_subscription_id`: la fila ya existe y sólo falta
    // asegurar su primer pago.
    if (error.code !== UNIQUE_VIOLATION) {
      console.error("[webhook] subscription insert error:", error);
      throw new Error(`subscription insert failed: ${error.message}`);
    }
    subscriptionDbId = (await readSubscriptionId(supabase, stripeSubscriptionId)) ?? undefined;
  } else if (contact && subscription.status !== "canceled") {
    // ANTES de registrar el pago a propósito: si el registro falla, el reintento
    // entra por "ya existe" y no manda nada. Después, ese fallo la perdería.
    await sendWelcomeEmail({ to: contact.email, name: contact.name });
  }

  // G4: registrar el primer invoice AQUÍ (el evento que tiene la metadata y crea
  // la sub), no en invoice.paid. Stripe emite invoice.paid ~1s ANTES que
  // checkout.session.completed, así que el handler de invoice.paid no encuentra
  // la fila todavía. recordInvoice es idempotente (upsert), de modo que el
  // invoice.paid que llega en paralelo no duplica.
  //
  // SÓLO el primero. Si este evento se repite tarde, la última factura puede ser
  // una renovación: registrada aquí parecería ya procesada, y su mes no se
  // contaría nunca.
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
  // First invoice (subscription_create): RED DE SEGURIDAD. Stripe normalmente emite
  // invoice.paid ANTES que checkout.session.completed, así que la fila de la sub aún
  // no existe y el registro primario del primer invoice lo hace handleCheckoutCompleted
  // (que tiene la metadata). Aquí solo registramos si la sub YA existe (orden inverso),
  // de forma idempotente. No encontrarla en este punto es esperado, no un error.
  if (invoice.billing_reason === "subscription_create") {
    const subscriptionId = getSubscriptionIdFromInvoice(invoice);
    if (!subscriptionId) {
      console.error("[webhook] invoice.paid (create): no subscription id", invoice.id);
      return;
    }
    const supabase = createServiceClient();
    const subscriptionDbId = await readSubscriptionId(supabase, subscriptionId);
    if (subscriptionDbId) await recordInvoice(invoice, subscriptionDbId);
    // else: la sub aún no existe; checkout.session.completed registrará el primer
    // invoice. No se loguea como error para no generar falsas alarmas en cada alta.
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

  // ¿YA ESTÁ REGISTRADA? Una repetida se cuenta abajo como un mes nuevo, y en
  // el mes 5 de 6 eso programaba en Stripe el fin del plazo: la cliente perdía
  // el mes 6 y quedaba registrada como baja. Cualquier repetida, no sólo la del
  // mes 5. Aquí sólo se LEE; quien decide si una factura cuenta sigue siendo
  // `record_invoice_and_advance`.
  //
  // Va DESPUÉS de leer la suscripción, y el orden importa: con dos copias a la
  // vez, preguntar primero deja un hueco en el que la otra copia registra y
  // avanza; ésta no habría visto la factura y leería el mes ya avanzado. En
  // este orden, si se leyó el mes avanzado, la factura ya se ve: se escriben en
  // la misma transacción.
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

  // El avance se CALCULA aquí, con la lógica probada de `ladder.ts`, y se
  // APLICA abajo en la misma transacción que registra la factura.
  // Va antes de hablar con Stripe porque puede fallar: así un fallo de lectura
  // no deja el fin programado sin `completed_at`, que se ve como una baja.
  const position = await nextContentPosition(supabase, sub, {
    billing_model: program?.billing_model ?? "rolling_monthly",
    duration_months: program?.duration_months ?? null,
  });

  // L2c — el final de un plazo fijo. Los diez precios son mensuales
  // recurrentes, así que sin esta llamada a una cliente de CuarentaMás se le
  // cobraba el mes 7, el 8 y los siguientes contra un contenido que se acabó en
  // el 6: cobrar por un servicio que no se presta.
  //
  // `cancel_at_period_end` y no una cancelación inmediata: el mes 6 ya está
  // pagado y se juega entero. Y va ANTES de registrar la factura a propósito
  // (regla 16) —es idempotente en Stripe, ponerla dos veces es un no-op—,
  // porque puesta después un fallo aquí sería definitivo: el reintento
  // encontraría la factura ya registrada, volvería sin hacer nada, y la
  // cancelación no se programaría nunca. Por lo mismo es seguro salir arriba
  // con una factura registrada: si le tocaba programar el fin, ya lo hizo.
  // Ya programada: no se vuelve a llamar. Otra factura después de que el
  // periodo acabara pegaría contra una suscripción ya cancelada, Stripe
  // devolvería 400, el handler relanzaría y ese evento no podría volver a
  // responder 200 nunca.
  const alreadyScheduled = !!(sub as SubWithVariant & { completed_at?: string | null }).completed_at;
  if (shouldComplete && !alreadyScheduled) {
    try {
      await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });
    } catch (err) {
      console.error("[webhook] no se pudo programar el fin del plazo fijo", err);
      throw err;
    }
  }

  // GUARDA DE IDEMPOTENCIA Y AVANCE, EN UNA SOLA TRANSACCIÓN (023, D16).
  // Antes eran dos escrituras con su propio commit, y la guarda es "la factura
  // se registró ahora": un fallo del avance dejaba la factura registrada y cada
  // reintento de Stripe se paraba en la guarda — el mes cobrado sin avanzar,
  // para siempre. Ahora, si el avance no se aplica, la factura tampoco queda.
  //
  // - `false`: otra copia la registró desde que se preguntó arriba. Nada que
  //   contar.
  // - error: no se escribió NADA (ni la factura). Se relanza, la ruta responde
  //   500 y Stripe reintenta desde el estado actual. Incluye la guarda
  //   optimista: dos `invoice.paid` DISTINTAS de la misma suscripción en
  //   paralelo leerían el mismo `content_ordinal`; la segunda no encuentra la
  //   fila como la leyó, y su reintento avanza un paso más desde la nueva.
  //
  // `program_variant_id` NO se pasa: es lo que compró y su vínculo con el
  // precio de Stripe; el peldaño en el que entrena es `content_variant_id`.
  // `p_complete` sella que la completion queda PROGRAMADA escribiendo
  // `completed_at` y `cancel_at_period_end` juntos —`completed_at` a solas no
  // significa "no habrá más cobros" y los lectores exigen las dos—. El `status`
  // tampoco se pasa: es lo que retira el contenido, y escribirlo ahora le
  // quitaría a la cliente el mes que acaba de pagar. Lo escribe el borrado, al
  // terminar el periodo (Decisión 1, enmendada).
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

/**
 * Registra el PRIMER invoice de una suscripción (checkout y la red de
 * seguridad de `subscription_create`). No avanza nada: el checkout ya siembra
 * `months_elapsed: 1` y el puntero inicial. Las renovaciones no pasan por aquí,
 * sino por `record_invoice_and_advance`, que registra y avanza en una sola
 * transacción.
 */
async function recordInvoice(
  invoice: Stripe.Invoice,
  subscriptionDbId?: string
): Promise<void> {
  if (!subscriptionDbId) return;
  const supabase = createServiceClient();
  // Idempotente: checkout.session.completed e invoice.paid pueden intentar registrar
  // el mismo primer invoice; la constraint UNIQUE stripe_invoice_id + ignoreDuplicates
  // evita duplicados y errores en la carrera de eventos (G4).
  const { error } = await supabase
    .from("invoices")
    .upsert(
      { subscription_id: subscriptionDbId, ...invoiceRecord(invoice) },
      { onConflict: "stripe_invoice_id", ignoreDuplicates: true }
    );

  if (error) {
    // Se relanza a propósito: la ruta responde 500 y Stripe reintenta. El
    // reintento es seguro porque el upsert es idempotente.
    console.error("[webhook] invoice upsert error:", error);
    throw new Error(`invoice upsert failed: ${error.message}`);
  }
}

/**
 * El currículo de una variante: sus posiciones tal como están AHORA.
 *
 * A diferencia de los lectores del portal, NO filtra por `program_series
 * .published`. Es deliberado: el puntero recorre el currículo que Aura ha
 * montado, y una serie sin publicar es un estado de edición transitorio, no un
 * hueco permanente. Saltársela dejaría a la cliente pasada de largo cuando Aura
 * publique; pararse en ella sólo deja el día vacío hasta que lo haga. La señal
 * de agotamiento de contenido del admin es la que avisa a tiempo.
 *
 * Lanza si no se pudo leer. Un currículo sin leer no es un currículo vacío: por
 * vacío, la posición se congela y la cliente paga un mes que repite.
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
 * La posición de contenido tras cobrar un mes.
 *
 * Lee el currículo EN ESTE MOMENTO —nunca un conteo guardado— para que publicar
 * una serie nueva no reordene a nadie: cada cliente avanza un paso desde donde
 * está. Devuelve `null` si la suscripción no tiene puntero ni variante que
 * sustituirlo, en cuyo caso el mes avanza igual y el contenido se queda como
 * estaba. Si algo no se pudo leer, lanza: todavía no se ha registrado nada.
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
    // El valor guardado, ANTES de contar esta factura: es la convención que
    // espera `advanceLadderPosition` y de la que depende que una CuarentaMás vea
    // su sexto mes en vez de congelarse en el quinto.
    monthsElapsed: sub.months_elapsed,
  });
}

type LocalSubscription = {
  id: string;
  profile_id: string;
  status: string;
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

export async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
  const supabase = createServiceClient();
  // Re-source the billing period from subscription items (Stripe API 2026+) so renewals stay fresh.
  const { current_period_start, current_period_end } = readPeriod(subscription);

  // Terminar no se espeja como cancelar. Stripe emite `updated` con estado
  // `canceled` A LA VEZ que el borrado, y el orden de entrega no está
  // garantizado: si llega primero, la fila todavía está en `active` con
  // `completed_at`, y copiar el estado a ciegas grabaría que se fue quien en
  // realidad terminó —y le quitaría el portal graduado— hasta que llegase el
  // borrado, o para siempre si no llega.
  //
  // La guarda es lo más estrecha posible a propósito: sólo bloquea el
  // `canceled` sobre una fila que está terminando. Los demás estados se siguen
  // espejando durante el último mes, que sigue siendo un mes normal.
  //
  // Un fallo de lectura o de escritura aquí NO lanza, a diferencia de los demás
  // handlers: este evento es una foto, y reintentar una vieja podría pisar otra
  // más nueva. Pendiente de decidir (D44).
  const { local } = await readLocalSubscription(supabase, subscription.id);
  const isCompleted =
    local?.status === "completed" ||
    (subscription.status === "canceled" &&
      isCompletionScheduled({
        completedAt: local?.completed_at,
        cancelAtPeriodEnd: local?.cancel_at_period_end,
      }));

  const { error } = await supabase
    .from("subscriptions")
    .update({
      ...(isCompleted
        ? {}
        : {
            // keep: Stripe Subscription.Status includes statuses ("incomplete", "incomplete_expired")
            // not in our SubscriptionStatus union; mapping via cast as the DB stores them as-is.
            status: subscription.status as import("@/lib/supabase/types").SubscriptionStatus,
          }),
      // La bandera NO se baja mientras la fila lleve `completed_at`: es una de
      // las dos señales de las que depende el veredicto del borrado, y
      // espejarla a ciegas desde Stripe (un evento que la reporte en false, o
      // una edición manual en el dashboard) volvería a partir en dos el estado
      // que la derivación única existe para juntar — y grabaría que se fue
      // quien terminó.
      ...(local?.completed_at && !subscription.cancel_at_period_end
        ? {}
        : { cancel_at_period_end: subscription.cancel_at_period_end }),
      current_period_start,
      current_period_end,
    })
    .eq("stripe_subscription_id", subscription.id);

  if (error) console.error("[webhook] subscription.updated error:", error);
}

export async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const supabase = createServiceClient();

  // L2c — hay DOS finales, y este handler es quien los distingue. Una
  // suscripción que traía `completed_at` llegó aquí porque su plazo terminó y
  // la cancelación estaba programada: eso es haber TERMINADO. Cualquier otra es
  // una baja. Escribir `canceled` sin mirar —como antes— dejaba grabado que se
  // fue quien en realidad acabó, y le quitaba el portal graduado. Sin poder leer
  // la fila no se sabe cuál de los dos es: se lanza y Stripe reintenta.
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

  const subRow = local ? { id: local.id, profile_id: local.profile_id } : null;

  // Se relanza en vez de tragárselo. Mientras la migración 017 no esté
  // aplicada, el CHECK de `status` rechaza `completed`: tragado, la fila se
  // queda en `active` con la suscripción ya cancelada en Stripe y la cliente
  // conserva TODO el contenido gratis y para siempre, sin que nada avise. Con
  // el 500, Stripe reintenta y el handler es seguro ante reentregas.
  if (error) {
    console.error("[webhook] subscription.deleted error:", error);
    throw new Error(`subscription.deleted status write failed: ${error.message}`);
  }

  // A9 — involuntary cancellation: dunning exhausted retries. Stripe tags why on
  // the object itself. Voluntary deletions (cancellation_requested) already have
  // a survey row from the portal flow, so we only auto-log payment failures here.
  const cancelReason = subscription.cancellation_details?.reason;
  // Quien terminó no se da de baja, ni siquiera si el último cobro se disputó:
  // graduada y "churn" a la vez sería un dato de baja falso.
  if (
    finalStatus !== "completed" &&
    (cancelReason === "payment_failed" || cancelReason === "payment_disputed") &&
    subRow
  ) {
    const row = subRow as { id: string; profile_id: string };
    // Idempotent: Stripe can redeliver customer.subscription.deleted. A subscription
    // is deleted once, so at most one involuntary row per subscription — skip if it
    // already exists rather than double-logging churn.
    const { data: existing } = await supabase
      .from("cancellation_surveys")
      .select("id")
      .eq("subscription_id", row.id)
      .eq("source", "involuntary")
      .maybeSingle();
    if (!existing) {
      const { error: surveyError } = await supabase.from("cancellation_surveys").insert({
        profile_id: row.profile_id,
        subscription_id: row.id,
        reason: "pago_fallido",
        source: "involuntary",
      });
      if (surveyError) console.error("[webhook] pago_fallido survey insert error:", surveyError);
    }
  }

  // El correo de "tu suscripción terminó" lleva un CTA de Reactivar: mandárselo
  // a quien acaba de COMPLETAR el programa es justo el marco que este cambio
  // rechaza, y la invita a reactivar algo que la propia app le refusa. Su
  // mensaje es el de la GraduatedCard.
  if (finalStatus !== "completed") {
    const contact = await getContactBySubscription(supabase, subscription.id);
    if (contact) await sendSubscriptionEndedEmail({ to: contact.email, name: contact.name });
  }
}

export async function handlePaymentFailed(invoice: Stripe.Invoice) {
  const subscriptionId = getSubscriptionIdFromInvoice(invoice);
  if (!subscriptionId) {
    console.error("[webhook] invoice.payment_failed: could not determine subscription id", invoice.id);
    return;
  }

  const supabase = createServiceClient();
  const { error } = await supabase
    .from("subscriptions")
    .update({ status: "past_due" })
    .eq("stripe_subscription_id", subscriptionId);

  if (error) console.error("[webhook] payment_failed update error:", error);

  const contact = await getContactBySubscription(supabase, subscriptionId);
  if (contact) await sendPaymentFailedEmail({ to: contact.email, name: contact.name });
}
