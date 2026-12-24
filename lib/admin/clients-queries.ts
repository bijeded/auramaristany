import "server-only";
import { requireAdmin } from "./auth";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { signPhotoUrls, type SignedPhoto } from "@/lib/storage/sign-photo-urls";
import {
  pickPrimarySubscription,
  canDeleteClient,
  type ClientListRow,
  type SubStatus,
  type CancellationSurveyLike,
} from "./clients-helpers";
import { countCompleted } from "@/lib/content/history-helpers";
import type { ExercisesDone } from "@/lib/content/history-helpers";

interface RawSubRow {
  profile_id: string;
  status: SubStatus;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
  completed_at: string | null;
  enrollment_date: string;
  created_at: string;
  profiles: {
    full_name: string;
    email: string;
    phone: string | null;
    progress_logs: { log_date: string }[] | null;
  } | null;
  program_variants: { name: string; price_mxn: number; programs: { name: string } | null } | null;
}

export async function getClientsList(): Promise<ClientListRow[]> {
  const auth = await requireAdmin();
  if (!auth.ok) throw new Error(auth.error);
  const supabase = await createClient();
  const { data } = await supabase
    .from("subscriptions")
    .select(
      "profile_id, status, cancel_at_period_end, completed_at, current_period_end, enrollment_date, created_at, profiles(full_name, email, phone, progress_logs(log_date)), program_variants!program_variant_id(name, price_mxn, programs(name))"
    )
    // Sólo el registro más reciente de cada quien.
    .order("log_date", { referencedTable: "profiles.progress_logs", ascending: false })
    .limit(1, { referencedTable: "profiles.progress_logs" });

  // keep: subscriptions JOIN profiles (+ progress_logs) JOIN program_variants JOIN programs — nested join not inferred.
  const rows = ((data ?? []) as RawSubRow[]).filter(
    (r) => r.profiles && r.program_variants
  );

  const byProfile = new Map<string, RawSubRow[]>();
  for (const r of rows) {
    const list = byProfile.get(r.profile_id) ?? [];
    list.push(r);
    byProfile.set(r.profile_id, list);
  }

  const result: ClientListRow[] = [];
  for (const subs of Array.from(byProfile.values())) {
    const primary = pickPrimarySubscription(subs) as RawSubRow | null;
    if (!primary) continue;
    result.push({
      profile_id: primary.profile_id,
      full_name: primary.profiles!.full_name,
      email: primary.profiles!.email,
      phone: primary.profiles!.phone,
      program_name: primary.program_variants!.programs?.name ?? "—",
      variant_name: primary.program_variants!.name,
      enrollment_date: primary.enrollment_date,
      current_period_end: primary.current_period_end,
      cancel_at_period_end: primary.cancel_at_period_end ?? false,
      completed_at: primary.completed_at,
      price_mxn: primary.program_variants!.price_mxn,
      status: primary.status,
      last_activity_date: primary.profiles!.progress_logs?.[0]?.log_date ?? null,
    });
  }

  result.sort((a, b) => a.full_name.localeCompare(b.full_name, "es"));
  return result;
}

export interface ClientSubscription {
  id: string;
  program_name: string;
  variant_name: string;
  billing_model: string;
  duration_months: number | null;
  months_elapsed: number;
  /**
   * Lo que paga (`program_variant_id`) frente a lo que hace (`content_variant_id`); la ficha muestra
   * las dos sólo cuando difieren.
   */
  rung_name: string | null;
  content_ordinal: number;
  content_loops: number;
  status: SubStatus;
  /** Las DOS señales del final programado; la ficha no deduce de una sola. */
  completed_at: string | null;
  cancel_at_period_end: boolean;
  enrollment_date: string;
  current_period_end: string | null;
  price_mxn: number;
  /** La encuesta de esta suscripción, o `null` (sin encuesta o aún viva). */
  cancellation_survey: CancellationSurveyLike | null;
}

export interface OnboardingAnswer { question: string; answer: string }
export interface ProgressEntry { date: string; title: string; focus: string | null; completed: boolean; doneCount: number }
export type ClientPhoto = SignedPhoto;
export interface PaymentEntry { date: string; amount: number; status: string }
export interface ClientMessage { id: string; subject: string; createdAt: string; readAt: string | null }

export interface ClientDetail {
  profile: { id: string; full_name: string; email: string; phone: string | null; avatar_url: string | null };
  subscriptions: ClientSubscription[];
  onboarding: OnboardingAnswer[];
  progress: ProgressEntry[];
  photos: ClientPhoto[];
  payments: PaymentEntry[];
  messages: ClientMessage[];
  canDelete: { ok: boolean; reason?: string };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function readRungNames(supabase: Supabase, ids: string[]): Promise<{ id: string; name: string }[]> {
  if (ids.length === 0) return [];
  const { data } = await supabase.from("program_variants").select("id, name").in("id", ids);
  return (data ?? []) as { id: string; name: string }[];
}

/** Las encuestas de estas suscripciones, la más reciente primero. */
async function readSurveys(
  supabase: Supabase,
  subIds: string[]
): Promise<{ subscription_id: string | null; reason: string; detail: string | null }[]> {
  if (subIds.length === 0) return [];
  const { data, error } = await supabase
    .from("cancellation_surveys")
    .select("subscription_id, reason, detail, created_at")
    .in("subscription_id", subIds)
    // Nada impide dos filas para una misma suscripción, así que se ordena y
    // se queda la primera: que decida la fecha, no el orden de inserción.
    // `nullsFirst: false` porque `created_at` es nullable (migración 011:
    // `default now()`, sin `not null`) y Postgres pone los NULL primero en
    // orden descendente — una fila sin fecha le ganaría a la más reciente.
    .order("created_at", { ascending: false, nullsFirst: false });
  // Aquí sí se mira el error: sin él, la ficha afirmaría "Sin motivo registrado".
  if (error) {
    console.error("[getClientDetail] cancellation_surveys read failed", error);
  }
  // keep: `types.ts` tipa `reason` como la unión, pero la base puede ir por delante (regla 8).
  return (data ?? []) as { subscription_id: string | null; reason: string; detail: string | null }[];
}

export async function getClientDetail(clientId: string): Promise<ClientDetail | null> {
  const auth = await requireAdmin();
  if (!auth.ok) throw new Error(auth.error);
  const supabase = await createClient();

  const [
    { data: rawProfile },
    { data: rawSubs },
    { data: rawQuestions },
    { data: rawResp },
    { data: rawLogs },
    { data: rawPhotos },
    { data: rawInvoices },
    { data: rawMsgs },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, phone, avatar_url")
      .eq("id", clientId)
      .maybeSingle(),
    supabase
      .from("subscriptions")
      .select(
        "id, status, completed_at, cancel_at_period_end, enrollment_date, current_period_end, months_elapsed, content_variant_id, content_ordinal, content_loops, program_variants!program_variant_id(name, price_mxn, programs(name, billing_model, duration_months))"
      )
      .eq("profile_id", clientId)
      .order("enrollment_date", { ascending: false }),
    supabase
      .from("onboarding_questions")
      .select("id, question_text, sort_order")
      .eq("is_active", true)
      .order("sort_order"),
    supabase
      .from("onboarding_responses")
      .select("responses")
      .eq("profile_id", clientId)
      .maybeSingle(),
    supabase
      .from("progress_logs")
      .select("log_date, completed, exercises_done, program_days(title, workout_focus)")
      .eq("profile_id", clientId)
      .order("log_date", { ascending: false }),
    supabase
      .from("progress_photos")
      .select("id, storage_path, taken_at, caption")
      .eq("profile_id", clientId)
      .order("taken_at", { ascending: false }),
    supabase
      .from("invoices")
      .select("amount_paid, invoice_date, status, subscriptions!inner(profile_id)")
      .eq("subscriptions.profile_id", clientId)
      .order("invoice_date", { ascending: false }),
    supabase
      .from("message_recipients")
      .select("read_at, messages(id, subject, created_at)")
      .eq("recipient_id", clientId),
  ]);
  const profile = rawProfile as ClientDetail["profile"] | null;
  if (!profile) return null;

  // Suscripciones
  type RawSub = {
    id: string; status: SubStatus; completed_at: string | null; cancel_at_period_end: boolean | null;
    enrollment_date: string; current_period_end: string | null; months_elapsed: number;
    content_variant_id: string | null; content_ordinal: number; content_loops: number;
    program_variants: { name: string; price_mxn: number; programs: { name: string; billing_model: string; duration_months: number | null } | null } | null;
  };

  // El join de arriba cuelga de lo comprado; el puntero puede apuntar a otra variante.
  const rungIds = Array.from(
    new Set(((rawSubs ?? []) as RawSub[]).map((s) => s.content_variant_id).filter((id): id is string => !!id))
  );
  // Motivos de baja, por `subscription_id` y no por perfil: con dos suscripciones, el perfil
  // mezclaría motivos, y las encuestas huérfanas quedan fuera solas.
  const subIds = ((rawSubs ?? []) as RawSub[]).map((s) => s.id);

  const [rungRows, surveyRows, photos] = await Promise.all([
    readRungNames(supabase, rungIds),
    readSurveys(supabase, subIds),
    // Fotos: filas vía RLS de admin, URLs firmadas vía service client.
    signPhotoUrls(createServiceClient(), rawPhotos ?? []),
  ]);
  const rungNames = new Map(rungRows.map((r) => [r.id, r.name]));
  const surveys = new Map<string, CancellationSurveyLike>();
  for (const r of surveyRows) {
    if (r.subscription_id && !surveys.has(r.subscription_id)) {
      surveys.set(r.subscription_id, { reason: r.reason, detail: r.detail });
    }
  }

  // keep: subscriptions JOIN program_variants JOIN programs — nested join not inferred.
  const subscriptions: ClientSubscription[] = ((rawSubs ?? []) as RawSub[])
    .filter((s) => s.program_variants)
    .map((s) => ({
      id: s.id,
      program_name: s.program_variants!.programs?.name ?? "—",
      variant_name: s.program_variants!.name,
      billing_model: s.program_variants!.programs?.billing_model ?? "rolling_monthly",
      duration_months: s.program_variants!.programs?.duration_months ?? null,
      months_elapsed: s.months_elapsed,
      rung_name: s.content_variant_id ? rungNames.get(s.content_variant_id) ?? null : null,
      content_ordinal: s.content_ordinal,
      content_loops: s.content_loops,
      status: s.status,
      completed_at: s.completed_at,
      cancel_at_period_end: s.cancel_at_period_end ?? false,
      enrollment_date: s.enrollment_date,
      current_period_end: s.current_period_end,
      price_mxn: s.program_variants!.price_mxn,
      cancellation_survey: surveys.get(s.id) ?? null,
    }));

  // Onboarding
  type Q = { id: string; question_text: string };
  const responses = ((rawResp as { responses: Record<string, unknown> } | null)?.responses) ?? {};
  const onboarding: OnboardingAnswer[] = ((rawQuestions ?? []) as Q[]).map((q) => {
    const v = responses[q.id];
    const answer = Array.isArray(v) ? v.join(" · ") : v == null || v === "" ? "—" : String(v);
    return { question: q.question_text, answer };
  });

  // Progreso
  type RawLog = { log_date: string; completed: boolean; exercises_done: ExercisesDone | null; program_days: { title: string; workout_focus: string | null } | null };
  // keep: progress_logs JOIN program_days — nested join shape not inferred.
  const progress: ProgressEntry[] = ((rawLogs ?? []) as RawLog[]).map((l) => ({
    date: l.log_date,
    title: l.program_days?.title ?? "Día",
    focus: l.program_days?.workout_focus ?? null,
    completed: l.completed,
    doneCount: countCompleted(l.exercises_done),
  }));

  // Pagos
  type RawInv = { amount_paid: number; invoice_date: string; status: string };
  // keep: invoices JOIN subscriptions!inner (profile_id filter) — join shape not inferred.
  const payments: PaymentEntry[] = ((rawInvoices ?? []) as RawInv[]).map((i) => ({
    date: i.invoice_date,
    amount: i.amount_paid,
    status: i.status,
  }));

  // Mensajes
  type RawMsg = { read_at: string | null; messages: { id: string; subject: string; created_at: string } | null };
  // keep: message_recipients JOIN messages — nested join shape not inferred.
  const messages: ClientMessage[] = ((rawMsgs ?? []) as RawMsg[])
    .filter((m) => m.messages)
    .map((m) => ({ id: m.messages!.id, subject: m.messages!.subject, createdAt: m.messages!.created_at, readAt: m.read_at }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    profile,
    subscriptions,
    onboarding,
    progress,
    photos,
    payments,
    messages,
    canDelete: canDeleteClient(subscriptions),
  };
}
