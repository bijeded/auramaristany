import { cancellationReasonLabel, deriveCancellationState, isChurned } from "@/lib/portal/cancellation";
import type { CancellationReason, SubscriptionStatus } from "@/lib/supabase/types";
import { mexicoDay } from "@/lib/calendar-day";

export interface FinanceSubRow {
  current_period_end: string | null; // ISO
  price_mxn: number;
  variant_name: string;
  /**
   * Las señales del ciclo de vida. `status` viaja aunque la consulta filtre `active`, para que una
   * consulta más ancha reparta bien en vez de perder filas.
   */
  status: SubscriptionStatus;
  cancel_at_period_end: boolean;
  completed_at: string | null;
}

/** Las tres cohortes en que se reparte una suscripción activa. */
export interface OutcomePartition {
  /** Vuelve a cobrar: alimenta el MRR y "Renuevan". */
  billing: FinanceSubRow[];
  /** Último mes ya pagado de un plazo fijo — se gradúa, no se va. */
  completing: FinanceSubRow[];
  /** Baja voluntaria agotando su periodo. */
  cancelling: FinanceSubRow[];
  /**
   * Ni cobra ni está terminando. Hoy siempre vacío (la consulta filtra `active`); existe para que
   * los cuatro baldes sumen siempre el total.
   */
  excluded: FinanceSubRow[];
}

/**
 * Reparte en las tres cohortes en una pasada, preguntando a `deriveCancellationState` (regla 13):
 * un balde por fila, así las tarjetas nunca se solapan.
 */
export function partitionByOutcome(rows: FinanceSubRow[]): OutcomePartition {
  const out: OutcomePartition = { billing: [], completing: [], cancelling: [], excluded: [] };
  for (const row of rows) {
    const { kind } = deriveCancellationState({
      status: row.status,
      cancelAtPeriodEnd: row.cancel_at_period_end,
      completedAt: row.completed_at,
    });
    if (kind === "completing") out.completing.push(row);
    else if (kind === "grace") out.cancelling.push(row);
    else if (kind === "eligible") out.billing.push(row);
    else out.excluded.push(row); // `completed` | `none` — ya terminaron.
  }
  return out;
}

export interface FinanceInvoiceRow {
  amount_paid: number;       // en pesos
  invoice_date: string;      // ISO
  program_name: string;
}

export interface RecentPaymentRow {
  invoice_date: string;      // ISO
  client_name: string;
  program_name: string;
  amount_paid: number;
  status: string;            // 'paid' | 'open' | 'void' | 'uncollectible'
}

/**
 * Fila para "Ingresos por variante": histórico completo, sin `invoice_date`. No reutilizar
 * `FinanceInvoiceRow`, que es de la ventana de 12 meses.
 */
export interface FinanceVariantInvoiceRow {
  amount_paid: number;       // en pesos
  variant_name: string;
}

export interface MonthRevenue { key: string; label: string; total: number }
export interface VariantCount { variant: string; count: number }
export interface VariantRevenue { variant: string; total: number }

const MXN = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  currencyDisplay: "narrowSymbol", // always "$" regardless of ICU build (avoids "MXN"/"MX$" drift)
  maximumFractionDigits: 0,
});

export function formatMXN(n: number): string {
  return MXN.format(Math.round(n));
}

export function computeMRR(subs: { price_mxn: number }[]): number {
  return subs.reduce((sum, s) => sum + s.price_mxn, 0);
}

function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function groupRevenueByMonth(
  invoices: FinanceInvoiceRow[],
  monthsBack = 12,
  now: Date = new Date()
): MonthRevenue[] {
  const buckets: MonthRevenue[] = [];
  const index = new Map<string, MonthRevenue>();
  // El mes actual es el de la Ciudad de México, igual que `invoice_date` (ADR 0007).
  const [year, month] = mexicoDay(now).split("-").map(Number);
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(year, month - 1 - i, 1));
    const key = monthKey(d);
    const label = d.toLocaleDateString("es-MX", { month: "short", timeZone: "UTC" }).replace(".", "");
    const bucket = { key, label, total: 0 };
    buckets.push(bucket);
    index.set(key, bucket);
  }
  for (const inv of invoices) {
    const bucket = index.get(monthKey(new Date(inv.invoice_date)));
    if (bucket) bucket.total += inv.amount_paid;
  }
  return buckets;
}

export function groupClientsByVariant(subs: { variant_name: string }[]): VariantCount[] {
  const counts = new Map<string, number>();
  for (const s of subs) counts.set(s.variant_name, (counts.get(s.variant_name) ?? 0) + 1);
  return Array.from(counts.entries())
    .map(([variant, count]) => ({ variant, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Ingreso histórico por variante. Cifra de DINERO (ADR 0004): no coincide con "Clientes por
 * variante", que cuenta personas, y no tiene por qué.
 */
export function groupRevenueByVariant(invoices: FinanceVariantInvoiceRow[]): VariantRevenue[] {
  const totals = new Map<string, number>();
  for (const inv of invoices) totals.set(inv.variant_name, (totals.get(inv.variant_name) ?? 0) + inv.amount_paid);
  return Array.from(totals.entries())
    .map(([variant, total]) => ({ variant, total }))
    // Una variante que suma 0 no es "ingreso cero": es una fila con una barra
    // invisible. La tarjeta lista sólo lo que tiene ingreso.
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);
}

/**
 * Sigue el orden de la tarjeta de clientes, para que las dos se lean lado a lado; las variantes que
 * sólo tienen ingreso van al final, por total.
 */
export function orderRevenueByClientsOrder(
  revenue: VariantRevenue[],
  clientsOrder: VariantCount[]
): VariantRevenue[] {
  const byVariant = new Map(revenue.map((r) => [r.variant, r]));
  const shared: VariantRevenue[] = [];

  for (const c of clientsOrder) {
    const row = byVariant.get(c.variant);
    if (!row) continue;   // tiene clientes pero aún no factura: no va en esta tarjeta
    shared.push(row);
    byVariant.delete(c.variant);
  }

  const revenueOnly = Array.from(byVariant.values()).sort((a, b) => b.total - a.total);
  return [...shared, ...revenueOnly];
}

export function computeRenewalsWithinDays(
  subs: { current_period_end: string | null; price_mxn: number }[],
  days: number,
  now: Date = new Date()
): { count: number; amount: number } {
  const horizon = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  let count = 0;
  let amount = 0;
  for (const s of subs) {
    if (!s.current_period_end) continue;
    const end = new Date(s.current_period_end);
    if (end >= now && end <= horizon) {
      count += 1;
      amount += s.price_mxn;
    }
  }
  return { count, amount };
}

export interface PaymentRow {
  invoice_date: string;          // ISO (timestamptz)
  profile_id: string | null;
  client_name: string;
  program_name: string;
  variant_name: string;
  amount_paid: number;           // en pesos
  status: string;                // 'paid' | 'open' | 'void' | 'uncollectible'
}

export type PaymentStatusFilter = "todos" | "paid" | "open" | "void" | "uncollectible";

/** Fila para "Cancelaciones por variante": cuenta personas, sin importe. */
export interface ChurnSubRow {
  status: SubscriptionStatus;
  variant_name: string;
}

export interface VariantChurn {
  variant: string;
  churned: number;
  /** Denominador: cuántas llegaron a ser clientes de esta variante, jamás. */
  everSubscribed: number;
  /** `churned / everSubscribed` en porcentaje entero. */
  rate: number;
}

/** Fila para "Razones de cancelación": sólo el motivo, sin el `detail` libre. */
export interface ReasonSurveyRow {
  reason: CancellationReason;
}

export interface ReasonCount {
  reason: CancellationReason;
  label: string;
  count: number;
  /** Parte del total de encuestas, en porcentaje entero. */
  share: number;
}

/**
 * Los estados que cuentan como "alguna vez fue cliente", el denominador de la fuga. `Record` con
 * default `false`: un estado desconocido no cuenta (regla 8).
 * Fuera `incomplete` e `incomplete_expired`: checkouts abandonados, que llevarían la tasa a cero.
 * Dentro `completed` (fue cliente; `isChurned` la saca del numerador) y `unpaid` (el listado la
 * trata como vencida, no como baja).
 */
const EVER_SUBSCRIBED: Record<string, true> = {
  active: true,
  trialing: true,
  past_due: true,
  unpaid: true,
  paused: true,
  completed: true,
  canceled: true,
  // El `satisfies` es sólo sobre las CLAVES: caza un estado mal escrito aquí en
  // tiempo de compilación sin angostar la búsqueda de arriba, que tiene que
  // seguir aceptando cualquier string para poder devolver `false`.
} satisfies Partial<Record<SubscriptionStatus, true>>;

/**
 * Bajas y tasa de fuga por variante, histórico completo. Personas, no dinero (ADR 0004): el
 * numerador sale de `isChurned` y el denominador de `EVER_SUBSCRIBED`.
 */
export function groupChurnByVariant(rows: ChurnSubRow[]): VariantChurn[] {
  const tally = new Map<string, { churned: number; everSubscribed: number }>();

  for (const row of rows) {
    if (!EVER_SUBSCRIBED[row.status]) continue;   // checkout abandonado o estado que no conocemos
    const bucket = tally.get(row.variant_name) ?? { churned: 0, everSubscribed: 0 };
    bucket.everSubscribed += 1;
    if (isChurned(row.status)) bucket.churned += 1;
    tally.set(row.variant_name, bucket);
  }

  return Array.from(tally.entries())
    .map(([variant, t]) => ({
      variant,
      churned: t.churned,
      everSubscribed: t.everSubscribed,
      rate: Math.round((t.churned / t.everSubscribed) * 100),
    }))
    // Sin bajas no hay fila: una barra de cero no es "fuga cero", es ruido.
    .filter((r) => r.churned > 0)
    // Por VOLUMEN, no por tasa: la barra mide cuánta gente se fue y el
    // porcentaje aporta el contexto que el volumen esconde. El desempate por
    // nombre hace el orden estable — sin él, dos variantes empatadas se
    // intercambian entre recargas según el orden de inserción del Map.
    .sort((a, b) => b.churned - a.churned || a.variant.localeCompare(b.variant, "es"));
}

/** Motivos de baja, histórico completo. Incluye `pago_fallido`, el único con remedio operativo. */
export function groupCancellationReasons(rows: ReasonSurveyRow[]): ReasonCount[] {
  if (rows.length === 0) return [];

  const counts = new Map<CancellationReason, number>();
  for (const row of rows) counts.set(row.reason, (counts.get(row.reason) ?? 0) + 1);

  return Array.from(counts.entries())
    .map(([reason, count]) => ({
      reason,
      label: cancellationReasonLabel(reason),
      count,
      share: Math.round((count / rows.length) * 100),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "es"));
}

/** El texto de la fila, `"3 (25%)"`. Enteros: la muestra no sostiene decimales. */
export function countWithShare(count: number, pct: number): string {
  return `${count} (${pct}%)`;
}

export function filterPaymentsByStatus(
  rows: PaymentRow[],
  status: PaymentStatusFilter
): PaymentRow[] {
  if (status === "todos") return rows;
  return rows.filter((r) => r.status === status);
}
