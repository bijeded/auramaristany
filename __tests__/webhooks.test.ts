import { describe, it, expect, vi, beforeEach } from "vitest";

// insert soporta `.select("id").single()`: el checkout necesita el id de la sub para su primer invoice.
const insertSingleMock = vi.fn(() => ({ data: { id: "db-sub-new" }, error: null }));
const insertMock = vi.fn((_payload: Record<string, unknown>) => ({
  select: () => ({ single: insertSingleMock }),
}));
// Con ignoreDuplicates, un conflicto devuelve []: así se distingue una factura nueva de una redelivery.
const upsertInsertedRows = vi.fn((): { data: unknown[] | null; error: unknown } => ({
  data: [{ id: "inv-new" }],
  error: null,
}));
const upsertMock = vi.fn((_payload: Record<string, unknown>, _opts?: Record<string, unknown>) => ({
  error: null,
  select: () => upsertInsertedRows(),
}));
// update().eq() is awaited directly ({ error }) by most handlers, and also chained
// .select().maybeSingle() by handleSubscriptionDeleted (needs the deleted row's ids).
const deletedRowMaybeSingle = vi.fn((): { data: unknown; error: unknown } => ({ data: null, error: null }));
// update().eq() se encadena hasta tres veces (id + guarda optimista) y termina en .select() o .maybeSingle().
const updatedRows = vi.fn((): { data: unknown[]; error: unknown } => ({
  data: [{ id: "db-sub-1" }],
  error: null,
}));
const updateEqChain: Record<string, unknown> = {};
const updateGuardMock = vi.fn((..._args: unknown[]) => updateEqChain);
Object.assign(updateEqChain, {
  error: null,
  eq: updateGuardMock,
  select: () => updatedRows(),
  maybeSingle: deletedRowMaybeSingle,
});
const updateEqMock = vi.fn((_col: string, _val: string) => ({
  error: null,
  eq: () => updateEqChain,
  select: () => ({ maybeSingle: deletedRowMaybeSingle }),
}));
const updateMock = vi.fn((_payload: Record<string, unknown>) => ({ eq: updateEqMock }));
const selectEqSingleMock = vi.fn(() => ({ data: null }));
// Chainable select: any number of .eq(), terminating in .single() or .maybeSingle().
const selectMaybeSingleMock = vi.fn((): { data: unknown } => ({ data: null }));
// Los motivos `pago_fallido` que ya tiene la suscripción.
const involuntaryRows = vi.fn((): { data: unknown[] | null; error: unknown } => ({ data: [], error: null }));
/** `.single()` como el cliente real: sin fila da error (PGRST116), no `null`. */
function singleRow(
  read: () => unknown = selectEqSingleMock
): { data: unknown; error?: unknown } {
  const result = read() as { data: unknown; error?: unknown };
  if (result.data === null && !result.error) {
    return { data: null, error: { message: "0 rows", code: "PGRST116" } };
  }
  return result;
}
const selectChain: {
  eq: () => typeof selectChain;
  single: () => ReturnType<typeof singleRow>;
  maybeSingle: typeof selectMaybeSingleMock;
  limit: () => ReturnType<typeof involuntaryRows>;
} = {
  eq: () => selectChain,
  limit: () => involuntaryRows(),
  single: () => singleRow(),
  maybeSingle: selectMaybeSingleMock,
};
const selectMock = vi.fn(() => selectChain);

// La fila que lee `handleSubscriptionDeleted` antes de decidir cómo terminó.
const subLookupRow = vi.fn((): { data: unknown; error: unknown } => ({
  data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: null, cancel_at_period_end: false },
  error: null,
}));

// Por tabla: el avance lee el mapeo de dos variantes y el `ladder_next_variant_id` de la actual.
const curriculumRows = vi.fn((): { data: unknown[]; error: unknown } => ({
  data: [
    { program_variant_id: "variant-1", series_id: "s1", ordinal: 1 },
    { program_variant_id: "variant-1", series_id: "s2", ordinal: 2 },
    { program_variant_id: "variant-1", series_id: "s3", ordinal: 3 },
  ],
  error: null,
}));
const ladderRow = vi.fn((): { data: unknown; error: unknown } => ({
  data: { id: "variant-1", ladder_next_variant_id: null },
  error: null,
}));

// ¿Ya está registrada la factura? Por defecto, no.
const invoiceLookup = vi.fn((_col: string, _val: string): { data: unknown; error: unknown } => ({
  data: null,
  error: null,
}));

// El contacto de quien compra, para la bienvenida.
const profileRow = vi.fn((): { data: unknown; error: unknown } => ({
  data: { email: "ana@example.com", full_name: "Ana" },
  error: null,
}));

const fromMock = vi.fn((table: string) => {
  if (table === "invoices") {
    return {
      insert: insertMock,
      upsert: upsertMock,
      update: updateMock,
      select: () => ({
        eq: (col: string, val: string) => ({ maybeSingle: async () => invoiceLookup(col, val) }),
      }),
    };
  }
  if (table === "variant_series_map") {
    return {
      insert: insertMock,
      upsert: upsertMock,
      update: updateMock,
      select: () => ({
        in: () => curriculumRows(),
        eq: () => curriculumRows(),
      }),
    };
  }
  if (table === "program_variants") {
    return {
      insert: insertMock,
      upsert: upsertMock,
      update: updateMock,
      select: () => ({ eq: () => ({ single: () => singleRow(ladderRow), maybeSingle: () => ladderRow() }) }),
    };
  }
  if (table === "subscriptions") {
    return {
      insert: insertMock,
      upsert: upsertMock,
      update: updateMock,
      // La lectura del final (`status`, `completed_at`) tiene su propia fila.
      select: (cols: string) => ({
        eq: () => ({
          single: () => singleRow(),
          maybeSingle: () =>
            cols.startsWith("id, profile_id, status") ? subLookupRow() : selectEqSingleMock(),
          in: () => ({ maybeSingle: () => subLookupRow() }),
        }),
      }),
    };
  }
  if (table === "profiles") {
    return { select: () => ({ eq: () => ({ single: () => singleRow(profileRow), maybeSingle: () => profileRow() }) }) };
  }
  return { insert: insertMock, upsert: upsertMock, update: updateMock, select: selectMock };
});

vi.mock("@/lib/email/send", () => ({
  sendWelcomeEmail: vi.fn().mockResolvedValue(undefined),
  sendPaymentFailedEmail: vi.fn().mockResolvedValue(undefined),
  sendSubscriptionEndedEmail: vi.fn().mockResolvedValue(undefined),
}));

// `record_invoice_and_advance` (migración 023); `data: false` = factura ya registrada.
const rpcResult = vi.fn((): { data: unknown; error: unknown } => ({ data: true, error: null }));
const rpcMock = vi.fn(async (_fn: string, _args: Record<string, unknown>) => rpcResult());
function rpcArgs(): Record<string, unknown> {
  return rpcMock.mock.calls[0][1];
}

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({ from: fromMock, rpc: rpcMock }),
}));

const retrieveMock = vi.fn();
/** La suscripción como la devuelve Stripe al completarse un checkout. */
function stripeSubscription(overrides: Record<string, unknown> = {}) {
  return {
    status: "active",
    cancel_at_period_end: false,
    start_date: 1749340800,
    items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    ...overrides,
  };
}
const stripeUpdateMock = vi.fn(async (..._args: unknown[]) => ({}));
vi.mock("@/lib/stripe", () => ({
  stripe: {
    subscriptions: {
      retrieve: (...args: unknown[]) => retrieveMock(...args),
      update: (...args: unknown[]) => stripeUpdateMock(...args),
    },
  },
}));

import {
  computeMonthsUpdate,
  handleCheckoutCompleted,
  handleSubscriptionUpdated,
  handleInvoicePaid,
  handleSubscriptionDeleted,
  handlePaymentFailed,
  invoiceRecord,
} from "@/lib/webhooks/stripe-handlers";
import { sendPaymentFailedEmail, sendSubscriptionEndedEmail, sendWelcomeEmail } from "@/lib/email/send";
import type Stripe from "stripe";

/** El evento `updated` cuando Stripe sigue teniendo la suscripción como la describe el evento. */
function receiveUpdated(subscription: Record<string, unknown>) {
  retrieveMock.mockResolvedValue(subscription);
  return handleSubscriptionUpdated(subscription as unknown as Stripe.Subscription);
}

describe("invoiceRecord", () => {
  // Una sola traducción para los dos caminos que registran facturas.
  it("convierte centavos a pesos y la fecha a YYYY-MM-DD", () => {
    const invoice = {
      id: "in_1",
      amount_paid: 99050,
      currency: "mxn",
      status: "paid",
      created: 1749340800,
    } as unknown as Stripe.Invoice;

    expect(invoiceRecord(invoice)).toEqual({
      stripe_invoice_id: "in_1",
      amount_paid: 990.5,
      currency: "mxn",
      status: "paid",
      invoice_date: "2025-06-07", // 2025-06-08T00:00Z = 7 jun 18:00 en CDMX
    });
  });

  // Regla 22: el día es el de la Ciudad de México, no el UTC.
  it("una factura de las 20:00 en la Ciudad de México lleva ese día, no el siguiente", () => {
    const invoice = {
      id: "in_3",
      amount_paid: 99000,
      currency: "mxn",
      status: "paid",
      created: 1769911200, // 2026-02-01T02:00Z = 31 ene 20:00 en CDMX
    } as unknown as Stripe.Invoice;

    expect(invoiceRecord(invoice).invoice_date).toBe("2026-01-31");
  });

  it("una factura de la mañana en la Ciudad de México lleva el mismo día", () => {
    const invoice = {
      id: "in_4",
      amount_paid: 99000,
      currency: "mxn",
      status: "paid",
      created: 1769839200, // 2026-01-31T06:00Z = 31 ene 00:00 en CDMX
    } as unknown as Stripe.Invoice;

    expect(invoiceRecord(invoice).invoice_date).toBe("2026-01-31");
  });

  it("sin status de Stripe, registra 'paid'", () => {
    const invoice = {
      id: "in_2",
      amount_paid: 0,
      currency: "mxn",
      status: null,
      created: 1749340800,
    } as unknown as Stripe.Invoice;

    expect(invoiceRecord(invoice).status).toBe("paid");
  });
});

describe("computeMonthsUpdate", () => {
  it("increments months_elapsed by 1", () => {
    const result = computeMonthsUpdate(1, "rolling_monthly", null);
    expect(result.newMonthsElapsed).toBe(2);
    expect(result.shouldComplete).toBe(false);
  });

  it("sets shouldComplete when fixed_term program reaches duration", () => {
    const result = computeMonthsUpdate(5, "fixed_term_monthly", 6);
    expect(result.newMonthsElapsed).toBe(6);
    expect(result.shouldComplete).toBe(true);
  });

  it("does not set shouldComplete for rolling programs", () => {
    const result = computeMonthsUpdate(10, "rolling_monthly", null);
    expect(result.shouldComplete).toBe(false);
  });

  it("does not set shouldComplete before reaching duration", () => {
    const result = computeMonthsUpdate(4, "fixed_term_monthly", 6);
    expect(result.shouldComplete).toBe(false);
  });

  it("does not set shouldComplete when duration is null", () => {
    const result = computeMonthsUpdate(5, "fixed_term_monthly", null);
    expect(result.shouldComplete).toBe(false);
  });
});

describe("handleCheckoutCompleted", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    retrieveMock.mockResolvedValue(stripeSubscription());
  });

  it("inserts current_period_start/end as ISO strings sourced from subscription items", async () => {
    const session = {
      id: "cs_test_123",
      metadata: { supabase_user_id: "user-1", variant_id: "variant-1" },
      subscription: "sub_123",
      customer: "cus_123",
    } as unknown as Stripe.Checkout.Session;

    await handleCheckoutCompleted(session);

    expect(retrieveMock).toHaveBeenCalledWith("sub_123", { expand: ["latest_invoice"] });
    expect(insertMock).toHaveBeenCalledTimes(1);
    const payload = insertMock.mock.calls[0][0];
    expect(payload.current_period_start).toBe(
      new Date(1749340800 * 1000).toISOString()
    );
    expect(payload.current_period_end).toBe(
      new Date(1751932800 * 1000).toISOString()
    );
  });

  it("fecha el alta con el día de México, no con el de UTC", async () => {
    // 19:00 del 4 de junio en México (ya día 5 en UTC), procesado dos días después: cuenta el día en que empezó.
    retrieveMock.mockResolvedValue(
      stripeSubscription({ start_date: Date.parse("2026-06-05T01:00:00Z") / 1000 })
    );
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime("2026-06-07T18:00:00Z");
    try {
      await handleCheckoutCompleted({
        id: "cs_test_evening",
        metadata: { supabase_user_id: "user-1", variant_id: "variant-1" },
        subscription: "sub_123",
        customer: "cus_123",
      } as unknown as Stripe.Checkout.Session);
    } finally {
      vi.useRealTimers();
    }

    expect(insertMock.mock.calls[0][0].enrollment_date).toBe("2026-06-04");
  });

  it("registra el primer invoice desde latest_invoice (no depende de invoice.paid) — G4", async () => {
    retrieveMock.mockResolvedValue(stripeSubscription({
      latest_invoice: {
        id: "in_first_xyz",
        billing_reason: "subscription_create",
        amount_paid: 99900,
        currency: "mxn",
        status: "paid",
        created: 1749340800,
      },
    }));
    const session = {
      id: "cs_test_456",
      metadata: { supabase_user_id: "user-2", variant_id: "variant-2" },
      subscription: "sub_456",
      customer: "cus_456",
    } as unknown as Stripe.Checkout.Session;

    await handleCheckoutCompleted(session);

    // La sub se inserta y SU primer invoice se registra en el mismo evento.
    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(upsertMock).toHaveBeenCalledTimes(1);
    const inv = upsertMock.mock.calls[0][0];
    expect(inv.subscription_id).toBe("db-sub-new");
    expect(inv.stripe_invoice_id).toBe("in_first_xyz");
    expect(inv.amount_paid).toBe(999);
    // Idempotente: no duplica si invoice.paid también lo intenta.
    expect(upsertMock.mock.calls[0][1]).toEqual({
      onConflict: "stripe_invoice_id",
      ignoreDuplicates: true,
    });
  });

  it("no registra invoice si latest_invoice no está pagado", async () => {
    retrieveMock.mockResolvedValue(stripeSubscription({
      latest_invoice: { id: "in_open", billing_reason: "subscription_create", amount_paid: 0, currency: "mxn", status: "open", created: 1749340800 },
    }));
    const session = {
      id: "cs_test_789",
      metadata: { supabase_user_id: "user-3", variant_id: "variant-3" },
      subscription: "sub_789",
      customer: "cus_789",
    } as unknown as Stripe.Checkout.Session;

    await handleCheckoutCompleted(session);

    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(upsertMock).not.toHaveBeenCalled();
  });

  it("lanza el error si stripe.subscriptions.retrieve falla para que Stripe reintente (D2)", async () => {
    retrieveMock.mockRejectedValue(new Error("Network error"));
    const session = {
      id: "cs_test_err",
      metadata: { supabase_user_id: "user-err", variant_id: "variant-err" },
      subscription: "sub_err",
      customer: "cus_err",
    } as unknown as Stripe.Checkout.Session;

    await expect(handleCheckoutCompleted(session)).rejects.toThrow("Network error");
    expect(insertMock).not.toHaveBeenCalled();
  });
});

describe("handleInvoicePaid - subscription_create", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue({ data: { id: "db-sub-1" }, error: null } as any);
  });

  it("registra (upsert idempotente) el primer invoice con el subscription_id de la BD — red de seguridad", async () => {
    const invoice = {
      id: "in_first_123",
      billing_reason: "subscription_create",
      amount_paid: 99000,
      currency: "mxn",
      status: "paid",
      created: 1749340800,
      parent: {
        type: "subscription_details",
        subscription_details: { subscription: "sub_123" },
      },
    } as unknown as Stripe.Invoice;

    await handleInvoicePaid(invoice);

    expect(upsertMock).toHaveBeenCalledTimes(1);
    const payload = upsertMock.mock.calls[0][0];
    expect(payload.subscription_id).toBe("db-sub-1");
    expect(payload.stripe_invoice_id).toBe("in_first_123");
    expect(payload.amount_paid).toBe(990);
    expect(upsertMock.mock.calls[0][1]).toEqual({
      onConflict: "stripe_invoice_id",
      ignoreDuplicates: true,
    });
  });
});

describe("handleInvoicePaid — idempotencia y avance del puntero", () => {
  function renewalInvoice(id = "in_renewal_1"): Stripe.Invoice {
    return {
      id,
      billing_reason: "subscription_cycle",
      amount_paid: 99000,
      currency: "mxn",
      status: "paid",
      created: 1749340800,
      parent: {
        type: "subscription_details",
        subscription_details: { subscription: "sub_123" },
      },
    } as unknown as Stripe.Invoice;
  }

  /** La fila de la suscripción tal como la lee el handler, con su puntero. */
  function subRow(overrides: Record<string, unknown> = {}) {
    return {
      data: {
        id: "db-sub-1",
        months_elapsed: 2,
        content_variant_id: "variant-1",
        content_ordinal: 2,
        content_loops: 0,
        program_variant_id: "variant-1",
        program_variants: {
          programs: { billing_model: "rolling_monthly", duration_months: null },
        },
        ...overrides,
      },
      error: null,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(subRow() as any);
    rpcResult.mockReturnValue({ data: true, error: null });
    invoiceLookup.mockReturnValue({ data: null, error: null });
    curriculumRows.mockReturnValue({
      data: [
        { program_variant_id: "variant-1", series_id: "s1", ordinal: 1 },
        { program_variant_id: "variant-1", series_id: "s2", ordinal: 2 },
        { program_variant_id: "variant-1", series_id: "s3", ordinal: 3 },
      ],
      error: null,
    });
    ladderRow.mockReturnValue({
      data: { id: "variant-1", ladder_next_variant_id: null },
      error: null,
    });
  });

  // En dos escrituras, un fallo entre ambas dejaba la factura registrada y el mes sin avanzar para siempre.
  it("registra y avanza en UNA sola llamada: ni upsert de la factura ni update aparte", async () => {
    await handleInvoicePaid(renewalInvoice());

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock.mock.calls[0][0]).toBe("record_invoice_and_advance");
    expect(upsertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("pasa la factura con la suscripción de la BD", async () => {
    await handleInvoicePaid(renewalInvoice());

    const args = rpcArgs();
    expect(args.p_subscription_id).toBe("db-sub-1");
    expect(args.p_stripe_invoice_id).toBe("in_renewal_1");
    expect(args.p_amount_paid).toBe(990);
    expect(args.p_currency).toBe("mxn");
    expect(args.p_status).toBe("paid");
    expect(args.p_invoice_date).toBe("2025-06-07");
  });

  // Sin los valores leídos, la guarda optimista no detecta que otra factura se adelantó.
  it("pasa como esperados los valores que leyó", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(subRow({ months_elapsed: 4, content_ordinal: 1 }) as any);

    await handleInvoicePaid(renewalInvoice());

    expect(rpcArgs().p_expected_months_elapsed).toBe(4);
    expect(rpcArgs().p_expected_content_ordinal).toBe(1);
  });

  it("una factura nueva avanza el mes Y el puntero, en la misma llamada", async () => {
    await handleInvoicePaid(renewalInvoice());

    const args = rpcArgs();
    expect(args.p_months_elapsed).toBe(3);
    expect(args.p_complete).toBe(false);
    expect(args.p_content_variant_id).toBe("variant-1");
    expect(args.p_content_ordinal).toBe(3);
    expect(args.p_content_loops).toBe(0);
  });

  it("una factura ya registrada no hace nada más", async () => {
    invoiceLookup.mockReturnValue({ data: { id: "inv-1" }, error: null });

    await expect(handleInvoicePaid(renewalInvoice())).resolves.toBeUndefined();

    expect(invoiceLookup).toHaveBeenCalledWith("stripe_invoice_id", "in_renewal_1");
    expect(stripeUpdateMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
    expect(upsertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("una redelivery simultánea (la función devuelve false) no escribe nada más", async () => {
    // Dos copias a la vez: la base decide cuál cuenta; una redelivery que avanzara saltaría un mes.
    rpcResult.mockReturnValue({ data: false, error: null });

    await expect(handleInvoicePaid(renewalInvoice())).resolves.toBeUndefined();
    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(upsertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  // El error ya deshizo también la factura: relanzar hace que el reintento la procese de nuevo.
  it("relanza si la función falla, para que Stripe reintente", async () => {
    rpcResult.mockReturnValue({
      data: null,
      error: { message: "avance no aplicado", code: "40001" },
    });

    await expect(handleInvoicePaid(renewalInvoice())).rejects.toThrow();
  });

  it("al agotar el peldaño pasa al siguiente en su primera posición", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(subRow({ content_ordinal: 3 }) as any);
    ladderRow.mockReturnValue({
      data: { id: "variant-1", ladder_next_variant_id: "variant-2" },
      error: null,
    });
    curriculumRows.mockReturnValue({
      data: [
        { program_variant_id: "variant-1", series_id: "s3", ordinal: 3 },
        { program_variant_id: "variant-2", series_id: "t1", ordinal: 1 },
        { program_variant_id: "variant-2", series_id: "t2", ordinal: 2 },
      ],
      error: null,
    });

    await handleInvoicePaid(renewalInvoice());

    expect(rpcArgs().p_content_variant_id).toBe("variant-2");
    expect(rpcArgs().p_content_ordinal).toBe(1);
  });

  it("en el último peldaño da la vuelta y cuenta la vuelta", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(subRow({ content_ordinal: 3 }) as any);

    await handleInvoicePaid(renewalInvoice());

    expect(rpcArgs().p_content_ordinal).toBe(1);
    expect(rpcArgs().p_content_loops).toBe(1);
  });

  it("una suscripción de plazo fijo cumplida congela el puntero", async () => {
    selectEqSingleMock.mockReturnValue(
      subRow({
        months_elapsed: 6,
        content_ordinal: 3,
        program_variants: {
          programs: { billing_model: "fixed_term_monthly", duration_months: 6 },
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      }) as any
    );

    await handleInvoicePaid(renewalInvoice());

    const args = rpcArgs();
    expect(args.p_content_ordinal).toBe(3);
    expect(args.p_content_loops).toBe(0);
    expect(args.p_content_variant_id).toBe("variant-1");
  });

  it("de plazo fijo, el mes ANTERIOR al último todavía avanza", async () => {
    // Con `months_elapsed: 5` y duración 6 tiene que avanzar a la 6: ya incrementado se congelaría en la 5.
    selectEqSingleMock.mockReturnValue(
      subRow({
        months_elapsed: 5,
        content_ordinal: 2,
        program_variants: {
          programs: { billing_model: "fixed_term_monthly", duration_months: 6 },
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      }) as any
    );

    await handleInvoicePaid(renewalInvoice());

    expect(rpcArgs().p_months_elapsed).toBe(6);
    expect(rpcArgs().p_content_ordinal).toBe(3);
  });

  it("sin puntero ni variante, el mes avanza y el contenido se queda como estaba", async () => {
    selectEqSingleMock.mockReturnValue(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      subRow({ content_variant_id: null, program_variant_id: null }) as any
    );

    await handleInvoicePaid(renewalInvoice());

    const args = rpcArgs();
    expect(args.p_months_elapsed).toBe(3);
    expect(args.p_content_variant_id).toBeNull();
    expect(args.p_content_ordinal).toBeNull();
    expect(args.p_content_loops).toBeNull();
  });

  // La función sólo escribe lo que recibe: `program_variant_id` y el `status` nunca se tocan.
  it("no pasa `program_variant_id` ni un estado de la suscripción", async () => {
    await handleInvoicePaid(renewalInvoice());

    expect(Object.keys(rpcArgs()).sort()).toEqual(
      [
        "p_amount_paid",
        "p_complete",
        "p_content_loops",
        "p_content_ordinal",
        "p_content_variant_id",
        "p_currency",
        "p_expected_content_ordinal",
        "p_expected_months_elapsed",
        "p_invoice_date",
        "p_months_elapsed",
        "p_status",
        "p_stripe_invoice_id",
        "p_subscription_id",
      ].sort()
    );
  });
});

describe("handleCheckoutCompleted — inicialización del puntero", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    retrieveMock.mockResolvedValue(stripeSubscription());
    curriculumRows.mockReturnValue({
      data: [
        { program_variant_id: "variant-1", series_id: "s4", ordinal: 4 },
        { program_variant_id: "variant-1", series_id: "s5", ordinal: 5 },
      ],
      error: null,
    });
  });

  function session(): Stripe.Checkout.Session {
    return {
      id: "cs_ptr",
      metadata: { supabase_user_id: "user-p", variant_id: "variant-1" },
      subscription: "sub_ptr",
      customer: "cus_ptr",
    } as unknown as Stripe.Checkout.Session;
  }

  it("arranca en la variante comprada y en su primera posición EXISTENTE", async () => {
    // Entra directo a cualquier nivel, en la primera posición existente del currículo.
    await handleCheckoutCompleted(session());

    const payload = insertMock.mock.calls[0][0];
    expect(payload.content_variant_id).toBe("variant-1");
    expect(payload.content_ordinal).toBe(4);
    expect(payload.content_loops).toBe(0);
  });
});

describe("handleSubscriptionUpdated", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateEqMock.mockReturnValue({ error: null, eq: () => updateEqChain, select: () => ({ maybeSingle: deletedRowMaybeSingle }) });
  });

  it("updates current_period_start/end as ISO strings from subscription items", async () => {
    const subscription = {
      id: "sub_123",
      status: "active",
      cancel_at_period_end: false,
      items: {
        data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }],
      },
    };

    await receiveUpdated(subscription);

    expect(updateMock).toHaveBeenCalledTimes(1);
    const payload = updateMock.mock.calls[0][0];
    expect(payload.current_period_start).toBe(
      new Date(1749340800 * 1000).toISOString()
    );
    expect(payload.current_period_end).toBe(
      new Date(1751932800 * 1000).toISOString()
    );
  });
});

describe("handleSubscriptionDeleted (A9 — involuntary logging)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // A prior describe pins updateEqMock via mockReturnValue; restore the chain here.
    updateEqMock.mockImplementation((_col: string, _val: string) => ({
      error: null,
      eq: () => updateEqChain,
      select: () => ({ maybeSingle: deletedRowMaybeSingle }),
    }));
    deletedRowMaybeSingle.mockReturnValue({ data: { id: "db-sub-1", profile_id: "p-1" }, error: null });
    // No pre-existing involuntary row by default (idempotency guard lookup).
    selectMaybeSingleMock.mockReturnValue({ data: null });
  });

  function deletedEvent(reason: string | null): Stripe.Subscription {
    return {
      id: "sub_stripe_1",
      cancellation_details: reason ? { reason } : null,
    } as unknown as Stripe.Subscription;
  }

  it("inserts a pago_fallido row on payment_failed", async () => {
    await handleSubscriptionDeleted(deletedEvent("payment_failed"));
    expect(fromMock).toHaveBeenCalledWith("cancellation_surveys");
    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({ profile_id: "p-1", subscription_id: "db-sub-1", reason: "pago_fallido", source: "involuntary" })
    );
  });

  it("inserts a pago_fallido row on payment_disputed", async () => {
    await handleSubscriptionDeleted(deletedEvent("payment_disputed"));
    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "pago_fallido", source: "involuntary" })
    );
  });

  it("does NOT insert a survey row on cancellation_requested (voluntary already logged)", async () => {
    await handleSubscriptionDeleted(deletedEvent("cancellation_requested"));
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("does NOT insert when there is no cancellation reason", async () => {
    await handleSubscriptionDeleted(deletedEvent(null));
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("is idempotent: does NOT insert a second pago_fallido row on redelivery", async () => {
    involuntaryRows.mockReturnValueOnce({ data: [{ id: "existing-row" }], error: null });
    await handleSubscriptionDeleted(deletedEvent("payment_failed"));
    expect(insertMock).not.toHaveBeenCalled();
  });
});

// Un plazo fijo termina de verdad: sin cancelar en Stripe, se cobraban los meses 7, 8…
describe("handleInvoicePaid — final de un plazo fijo", () => {
  function renewalInvoice(id = "in_final"): Stripe.Invoice {
    return {
      id,
      billing_reason: "subscription_cycle",
      amount_paid: 99000,
      currency: "mxn",
      status: "paid",
      created: 1749340800,
      parent: { type: "subscription_details", subscription_details: { subscription: "sub_123" } },
    } as unknown as Stripe.Invoice;
  }

  function fixedTermSub(monthsElapsed: number) {
    return {
      data: {
        id: "db-sub-1",
        months_elapsed: monthsElapsed,
        content_variant_id: "variant-1",
        content_ordinal: monthsElapsed,
        content_loops: 0,
        program_variant_id: "variant-1",
        stripe_subscription_id: "sub_123",
        program_variants: {
          programs: { billing_model: "fixed_term_monthly", duration_months: 6 },
        },
      },
      error: null,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    updateEqMock.mockImplementation(() => ({
      error: null,
      eq: () => updateEqChain,
      select: () => ({ maybeSingle: deletedRowMaybeSingle }),
    }));
    rpcResult.mockReturnValue({ data: true, error: null });
    invoiceLookup.mockReturnValue({ data: null, error: null });
    curriculumRows.mockReturnValue({
      data: [1, 2, 3, 4, 5, 6].map((n) => ({
        program_variant_id: "variant-1",
        series_id: `s${n}`,
        ordinal: n,
      })),
      error: null,
    });
    ladderRow.mockReturnValue({ data: { id: "variant-1", ladder_next_variant_id: null }, error: null });
    stripeUpdateMock.mockResolvedValue({});
  });

  // Se llega a 6 al EMPEZAR el sexto mes: cancelar a fin de periodo deja jugar el mes pagado y evita el séptimo.
  it("la factura que lleva al mes 6 de 6 programa la cancelación a fin de periodo", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);

    await handleInvoicePaid(renewalInvoice());

    expect(stripeUpdateMock).toHaveBeenCalledWith("sub_123", { cancel_at_period_end: true });
  });

  // Las dos señales se escriben juntas: `p_complete` escribe `completed_at` y `cancel_at_period_end`.
  it("espeja también cancel_at_period_end, sin dejar ventana", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);

    await handleInvoicePaid(renewalInvoice());

    expect(rpcArgs().p_complete).toBe(true);
  });

  // Antes de la guarda de idempotencia (regla 16): después, un fallo no se reintentaría nunca.
  it("programa la cancelación en Stripe antes de registrar la factura", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);

    await handleInvoicePaid(renewalInvoice());

    expect(stripeUpdateMock.mock.invocationCallOrder[0]).toBeLessThan(
      rpcMock.mock.invocationCallOrder[0]
    );
  });

  it("y sella completed_at, sin tocar todavía el estado", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);

    await handleInvoicePaid(renewalInvoice());

    const args = rpcArgs();
    expect(args.p_complete).toBe(true);
    // El estado de la suscripción lo escribe el borrado al terminar el periodo; `p_status` es el de la factura.
    expect(args.p_status).toBe("paid");
    expect(args.p_months_elapsed).toBe(6);
  });

  it("la factura anterior no programa nada: aún le quedan meses", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(4) as any);

    await handleInvoicePaid(renewalInvoice());

    expect(stripeUpdateMock).not.toHaveBeenCalled();
    expect(rpcArgs().p_complete).toBe(false);
  });

  it("no hace falta una factura posterior: el mes 7 no llega a existir", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);
    await handleInvoicePaid(renewalInvoice());
    expect(stripeUpdateMock).toHaveBeenCalledTimes(1);
  });

  it("una suscripción rolling no termina nunca, por muchos meses que lleve", async () => {
    selectEqSingleMock.mockReturnValue({
      data: {
        ...fixedTermSub(24).data,
        program_variants: { programs: { billing_model: "rolling_monthly", duration_months: null } },
      },
      error: null,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    await handleInvoicePaid(renewalInvoice());

    expect(stripeUpdateMock).not.toHaveBeenCalled();
    expect(rpcArgs().p_complete).toBe(false);
  });

  it("si Stripe falla se relanza, para que el reintento pueda programarla", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);
    stripeUpdateMock.mockRejectedValue(new Error("stripe caído"));

    await expect(handleInvoicePaid(renewalInvoice())).rejects.toThrow();
    // Nada se escribió: el reintento entra por el camino completo.
    expect(rpcMock).not.toHaveBeenCalled();
    expect(upsertMock).not.toHaveBeenCalled();
  });

  // Una repetida en el mes 5 de 6 se contaba como la sexta y le quitaba el mes 6.
  it("una factura ya registrada en el mes 5 de 6 no programa el fin", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);
    invoiceLookup.mockReturnValue({ data: { id: "inv-5" }, error: null });
    rpcResult.mockReturnValue({ data: false, error: null });

    await expect(handleInvoicePaid(renewalInvoice())).resolves.toBeUndefined();

    expect(stripeUpdateMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  // Con la factura primero, la otra copia podría registrar entre las dos lecturas.
  it("lee la suscripción antes de preguntar por la factura", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);

    await handleInvoicePaid(renewalInvoice());

    expect(invoiceLookup).toHaveBeenCalledTimes(1);
    expect(selectEqSingleMock.mock.invocationCallOrder[0]).toBeLessThan(
      invoiceLookup.mock.invocationCallOrder[0]
    );
    expect(invoiceLookup.mock.invocationCallOrder[0]).toBeLessThan(
      stripeUpdateMock.mock.invocationCallOrder[0]
    );
  });

  // Contra una suscripción ya borrada, Stripe daría 400 en cada reintento.
  it("otra factura nueva con el fin ya programado no vuelve a llamar a Stripe", async () => {
    const ending = fixedTermSub(6);
    selectEqSingleMock.mockReturnValue({
      ...ending,
      data: { ...ending.data, completed_at: "2026-07-01T00:00:00Z" },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    await handleInvoicePaid(renewalInvoice());

    expect(stripeUpdateMock).not.toHaveBeenCalled();
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });

  it("si no se puede comprobar la factura, falla sin tocar nada para que Stripe reintente", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);
    invoiceLookup.mockReturnValue({ data: null, error: { message: "timeout" } });

    await expect(handleInvoicePaid(renewalInvoice())).rejects.toThrow();

    expect(stripeUpdateMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
  });
});

describe("handleSubscriptionDeleted — terminar no es irse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateEqMock.mockImplementation(() => ({
      error: null,
      eq: () => updateEqChain,
      select: () => ({ maybeSingle: deletedRowMaybeSingle }),
    }));
    deletedRowMaybeSingle.mockReturnValue({ data: { id: "db-sub-1", profile_id: "p-1" }, error: null });
    selectMaybeSingleMock.mockReturnValue({ data: null });
  });

  function deletedEvent(reason: string | null = "cancellation_requested"): Stripe.Subscription {
    return {
      id: "sub_stripe_1",
      cancellation_details: reason ? { reason } : null,
    } as unknown as Stripe.Subscription;
  }

  it("una suscripción que traía completed_at termina COMPLETADA, no cancelada", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await handleSubscriptionDeleted(deletedEvent());

    expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ status: "completed" }));
  });

  it("una baja normal sigue siendo cancelada", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: null, cancel_at_period_end: false },
      error: null,
    });

    await handleSubscriptionDeleted(deletedEvent());

    expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ status: "canceled" }));
  });

  // Una redelivery convertiría en baja a quien terminó.
  it("un estado ya completed no se degrada en una redelivery", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "completed", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await handleSubscriptionDeleted(deletedEvent());

    const statuses = updateMock.mock.calls.map((c) => c[0].status);
    expect(statuses).not.toContain("canceled");
  });

  // Tragado, un CHECK que rechace `completed` dejaría la fila `active` con la suscripción ya cancelada.
  it("si la escritura del estado falla, se relanza para que Stripe reintente", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: null, cancel_at_period_end: false },
      error: null,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    updateEqMock.mockImplementation((() => ({ error: { message: "check violado" } })) as any);

    await expect(handleSubscriptionDeleted(deletedEvent())).rejects.toThrow();
  });

  it("a quien termina no se le manda el correo de 'tu suscripción terminó'", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await handleSubscriptionDeleted(deletedEvent());

    const { sendSubscriptionEndedEmail } = await import("@/lib/email/send");
    expect(sendSubscriptionEndedEmail).not.toHaveBeenCalled();
  });

  it("a quien se da de baja sí", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: null, cancel_at_period_end: false },
      error: null,
    });
    profileRow.mockReturnValue({ data: { email: "ana@example.com", full_name: "Ana" }, error: null });

    await handleSubscriptionDeleted(deletedEvent());

    const { sendSubscriptionEndedEmail } = await import("@/lib/email/send");
    expect(sendSubscriptionEndedEmail).toHaveBeenCalled();
  });

  // Graduada y "churn" a la vez sería un dato de baja falso.
  it("terminar no escribe encuesta ni con un cobro disputado", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await handleSubscriptionDeleted(deletedEvent("payment_disputed"));

    expect(insertMock).not.toHaveBeenCalled();
  });

  it("una marca vieja de L2b (sin cancelación) no cuenta como final programado", async () => {
    subLookupRow.mockReturnValue({
      data: {
        id: "db-sub-1", profile_id: "p-1", status: "active",
        completed_at: "2026-01-01T00:00:00Z", cancel_at_period_end: false,
      },
      error: null,
    });

    await handleSubscriptionDeleted({
      id: "sub_stripe_1",
      cancellation_details: { reason: "cancellation_requested" },
    } as unknown as Stripe.Subscription);

    expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ status: "canceled" }));
  });

  it("terminar no escribe encuesta de baja involuntaria", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await handleSubscriptionDeleted(deletedEvent("cancellation_requested"));

    expect(insertMock).not.toHaveBeenCalled();
  });
});

describe("handleSubscriptionUpdated — no degrada una terminada", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateEqMock.mockImplementation(() => ({
      error: null,
      eq: () => updateEqChain,
      select: () => ({ maybeSingle: deletedRowMaybeSingle }),
    }));
  });

  // Espejar el `canceled` que acompaña al borrado quitaría el portal graduado.
  it("no espeja el estado de Stripe sobre una fila ya completed", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "completed", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await receiveUpdated({
      id: "sub_123",
      status: "canceled",
      cancel_at_period_end: true,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    });

    const payload = updateMock.mock.calls[0]?.[0];
    expect(payload?.status).toBeUndefined();
    // El periodo sí se refresca: es información, no una degradación.
    expect(payload?.current_period_end).toBeTruthy();
  });

  // `updated` puede llegar antes que el borrado, con la fila aún `active` y `completed_at` puesto.
  it("no graba canceled sobre una fila que está terminando, aunque llegue antes que el borrado", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await receiveUpdated({
      id: "sub_123",
      status: "canceled",
      cancel_at_period_end: true,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    });

    expect(updateMock.mock.calls[0][0].status).toBeUndefined();
  });

  // La guarda es estrecha: el último mes es un mes normal.
  it("durante el último mes los demás estados sí se espejan", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await receiveUpdated({
      id: "sub_123",
      status: "past_due",
      cancel_at_period_end: true,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    });

    expect(updateMock.mock.calls[0][0].status).toBe("past_due");
  });

  it("una fila normal sí espeja el estado", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: null, cancel_at_period_end: false },
      error: null,
    });

    await receiveUpdated({
      id: "sub_123",
      status: "past_due",
      cancel_at_period_end: false,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    });

    expect(updateMock.mock.calls[0][0].status).toBe("past_due");
  });
});

describe("handleSubscriptionUpdated — no parte en dos el estado del final", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateEqMock.mockImplementation(() => ({
      error: null,
      eq: () => updateEqChain,
      select: () => ({ maybeSingle: deletedRowMaybeSingle }),
    }));
  });

  // El veredicto del borrado depende de esta bandera.
  it("no baja cancel_at_period_end sobre una fila que está terminando", async () => {
    subLookupRow.mockReturnValue({
      data: {
        id: "db-sub-1", profile_id: "p-1", status: "active",
        completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true,
      },
      error: null,
    });

    await receiveUpdated({
      id: "sub_123",
      status: "active",
      cancel_at_period_end: false,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    });

    expect(updateMock.mock.calls[0][0].cancel_at_period_end).toBeUndefined();
  });

  it("una baja voluntaria normal sí la espeja en los dos sentidos", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: null, cancel_at_period_end: true },
      error: null,
    });

    await receiveUpdated({
      id: "sub_123",
      status: "active",
      cancel_at_period_end: false,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    });

    expect(updateMock.mock.calls[0][0].cancel_at_period_end).toBe(false);
  });
});

// Un fallo de la base no es una respuesta: contestar 200 haría permanente un error de un momento.
describe("si la base de datos falla, el evento falla y Stripe reintenta", () => {
  const dbDown = { data: null, error: { message: "timeout", code: "57014" } };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const subRead = (result: unknown) => selectEqSingleMock.mockReturnValue(result as any);

  function invoice(billing_reason: string): Stripe.Invoice {
    return {
      id: "in_1",
      billing_reason,
      amount_paid: 99000,
      currency: "mxn",
      status: "paid",
      created: 1749340800,
      parent: { type: "subscription_details", subscription_details: { subscription: "sub_123" } },
    } as unknown as Stripe.Invoice;
  }

  function fixedTermAt(months: number) {
    return {
      data: {
        id: "db-sub-1",
        months_elapsed: months,
        completed_at: null,
        content_variant_id: "variant-1",
        content_ordinal: months,
        content_loops: 0,
        program_variant_id: "variant-1",
        program_variants: { programs: { billing_model: "fixed_term_monthly", duration_months: 6 } },
      },
      error: null,
    };
  }

  const curriculum = {
    data: [1, 2, 3, 4, 5, 6].map((n) => ({
      program_variant_id: "variant-1",
      series_id: `s${n}`,
      ordinal: n,
    })),
    error: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    subRead(fixedTermAt(2));
    invoiceLookup.mockReturnValue({ data: null, error: null });
    curriculumRows.mockReturnValue(curriculum);
    ladderRow.mockReturnValue({ data: { id: "variant-1", ladder_next_variant_id: null }, error: null });
    rpcResult.mockReturnValue({ data: true, error: null });
    stripeUpdateMock.mockResolvedValue({});
  });

  describe("renovación", () => {
    it("no se pudo leer la suscripción: no toca nada", async () => {
      subRead(dbDown);

      await expect(handleInvoicePaid(invoice("subscription_cycle"))).rejects.toThrow();

      expect(stripeUpdateMock).not.toHaveBeenCalled();
      expect(rpcMock).not.toHaveBeenCalled();
    });

    it("primera factura, no se pudo leer la suscripción: no la da por inexistente", async () => {
      subRead(dbDown);

      await expect(handleInvoicePaid(invoice("subscription_create"))).rejects.toThrow();

      expect(upsertMock).not.toHaveBeenCalled();
    });

    it("la suscripción de verdad no existe: se contesta bien y no se registra", async () => {
      subRead({ data: null, error: null });

      await expect(handleInvoicePaid(invoice("subscription_cycle"))).resolves.toBeUndefined();
      await expect(handleInvoicePaid(invoice("subscription_create"))).resolves.toBeUndefined();

      expect(rpcMock).not.toHaveBeenCalled();
      expect(upsertMock).not.toHaveBeenCalled();
    });

    it("no se pudo leer el currículo: no cuenta el mes sin avanzar el contenido", async () => {
      curriculumRows.mockReturnValue({ data: [], error: { message: "timeout" } });

      await expect(handleInvoicePaid(invoice("subscription_cycle"))).rejects.toThrow();

      expect(rpcMock).not.toHaveBeenCalled();
    });

    it("no se pudo leer el siguiente peldaño: no cuenta el mes sin avanzar el contenido", async () => {
      ladderRow.mockReturnValue({ data: null, error: { message: "timeout" } });

      await expect(handleInvoicePaid(invoice("subscription_cycle"))).rejects.toThrow();

      expect(rpcMock).not.toHaveBeenCalled();
    });

    it("el peldaño no existe de verdad: el mes cuenta igual", async () => {
      ladderRow.mockReturnValue({ data: null, error: null });

      await handleInvoicePaid(invoice("subscription_cycle"));

      expect(rpcArgs().p_content_ordinal).toBe(3);
    });

    it("último mes: el reintento registra el final una sola vez", async () => {
      subRead(fixedTermAt(5));
      curriculumRows.mockReturnValueOnce({ data: [], error: { message: "timeout" } });

      await expect(handleInvoicePaid(invoice("subscription_cycle"))).rejects.toThrow();
      await handleInvoicePaid(invoice("subscription_cycle"));

      // La lectura va antes que Stripe: el primer intento no llegó a tocarlo.
      expect(stripeUpdateMock).toHaveBeenCalledTimes(1);
      expect(rpcMock).toHaveBeenCalledTimes(1);
      expect(rpcArgs().p_complete).toBe(true);
    });
  });

  describe("alta", () => {
    const session = {
      id: "cs_1",
      metadata: { supabase_user_id: "user-1", variant_id: "variant-1" },
      subscription: "sub_123",
      customer: "cus_123",
    } as unknown as Stripe.Checkout.Session;
    const duplicate = { data: null, error: { message: "duplicate key", code: "23505" } };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const insertOnce = (result: unknown) => insertSingleMock.mockReturnValueOnce(result as any);

    function latestInvoice(billing_reason: string, overrides: Record<string, unknown> = {}) {
      retrieveMock.mockResolvedValue(stripeSubscription({
        latest_invoice: {
          id: "in_latest", billing_reason, amount_paid: 99000, currency: "mxn", status: "paid", created: 1749340800,
        },
        ...overrides,
      }));
    }

    beforeEach(() => {
      latestInvoice("subscription_create");
      subRead({ data: { id: "db-sub-1" }, error: null });
    });

    it("no se pudo guardar la suscripción: pagó, así que no se da por hecha", async () => {
      insertOnce(dbDown);

      await expect(handleCheckoutCompleted(session)).rejects.toThrow();

      expect(upsertMock).not.toHaveBeenCalled();
      expect(sendWelcomeEmail).not.toHaveBeenCalled();
    });

    it("no se pudo leer el currículo: no crea la suscripción con un inicio inventado", async () => {
      curriculumRows.mockReturnValue({ data: [], error: { message: "timeout" } });

      await expect(handleCheckoutCompleted(session)).rejects.toThrow();

      expect(insertMock).not.toHaveBeenCalled();
    });

    // Después de insertar no serviría: el reintento entra por "ya existe".
    it("no se pudo leer el contacto: falla antes de guardar, para no perder la bienvenida", async () => {
      profileRow.mockReturnValueOnce(dbDown);

      await expect(handleCheckoutCompleted(session)).rejects.toThrow();

      expect(insertMock).not.toHaveBeenCalled();
    });

    it("sin perfil no hay a quién dar la bienvenida, pero se intenta guardar", async () => {
      profileRow.mockReturnValueOnce({ data: null, error: null });

      await handleCheckoutCompleted(session);

      expect(insertMock).toHaveBeenCalledTimes(1);
      expect(sendWelcomeEmail).not.toHaveBeenCalled();
    });

    // El reintento puede llegar horas después: guardada `active`, conservaría el acceso gratis.
    it("Stripe ya la canceló antes del reintento: se guarda cancelada y sin bienvenida", async () => {
      latestInvoice("subscription_create", { status: "canceled" });

      await handleCheckoutCompleted(session);

      expect(insertMock.mock.calls[0][0].status).toBe("canceled");
      expect(sendWelcomeEmail).not.toHaveBeenCalled();
      expect(upsertMock).toHaveBeenCalledTimes(1);
    });

    it("guarda también una baja programada antes del reintento", async () => {
      latestInvoice("subscription_create", { cancel_at_period_end: true });

      await handleCheckoutCompleted(session);

      expect(insertMock.mock.calls[0][0].status).toBe("active");
      expect(insertMock.mock.calls[0][0].cancel_at_period_end).toBe(true);
    });

    it("ya existía: registra el primer pago que faltara y no repite la bienvenida", async () => {
      insertOnce(duplicate);

      await handleCheckoutCompleted(session);

      expect(upsertMock).toHaveBeenCalledTimes(1);
      expect(upsertMock.mock.calls[0][0].subscription_id).toBe("db-sub-1");
      expect(sendWelcomeEmail).not.toHaveBeenCalled();
    });

    it("ya existía pero no se pudo leer: falla en vez de dejar el pago sin registrar", async () => {
      insertOnce(duplicate);
      subRead(dbDown);

      await expect(handleCheckoutCompleted(session)).rejects.toThrow();
    });

    // Si la bienvenida fuera después del pago, este fallo la perdería.
    it("falla el registro del primer pago: la bienvenida ya salió, una vez", async () => {
      upsertMock.mockReturnValueOnce({ error: { message: "timeout" }, select: () => upsertInsertedRows() } as never);

      await expect(handleCheckoutCompleted(session)).rejects.toThrow();

      expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
    });

    // Registrada aquí, una renovación parecería procesada y su mes no se contaría.
    it("la última factura es una renovación: no la registra", async () => {
      latestInvoice("subscription_cycle");

      await handleCheckoutCompleted(session);
      insertOnce(duplicate);
      await handleCheckoutCompleted(session);

      expect(upsertMock).not.toHaveBeenCalled();
    });
  });

  describe("final", () => {
    it("no se pudo leer la suscripción: no la registra como baja ni manda correo", async () => {
      subLookupRow.mockReturnValueOnce(dbDown);

      await expect(
        handleSubscriptionDeleted({ id: "sub_123", cancellation_details: null } as unknown as Stripe.Subscription)
      ).rejects.toThrow();

      expect(updateMock).not.toHaveBeenCalled();
      expect(sendSubscriptionEndedEmail).not.toHaveBeenCalled();
    });
  });
});

// El evento sólo avisa: lo que se guarda es lo que Stripe tiene ahora. Así un reintento tardío no deshace nada.
describe("la suscripción guardada sigue a Stripe, no al evento", () => {
  const dbDown = { data: null, error: { message: "timeout", code: "57014" } };
  const period = { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] };

  function localRow(overrides: Record<string, unknown> = {}) {
    return {
      data: {
        id: "db-sub-1", profile_id: "p-1", status: "active",
        completed_at: null, cancel_at_period_end: false, ...overrides,
      },
      error: null,
    };
  }

  function subscription(overrides: Record<string, unknown> = {}) {
    return {
      id: "sub_123", status: "active", cancel_at_period_end: false, items: period, ...overrides,
    } as unknown as Stripe.Subscription;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    updateEqMock.mockImplementation(() => ({
      error: null,
      eq: updateGuardMock,
      select: () => ({ maybeSingle: deletedRowMaybeSingle }),
    }));
    subLookupRow.mockReturnValue(localRow());
    updatedRows.mockReturnValue({ data: [{ id: "db-sub-1" }], error: null });
    retrieveMock.mockResolvedValue(subscription());
    profileRow.mockReturnValue({ data: { email: "ana@example.com", full_name: "Ana" }, error: null });
  });

  describe("`updated`", () => {
    it("un `past_due` viejo no pisa a quien ya pagó", async () => {
      await handleSubscriptionUpdated(subscription({ status: "past_due" }));

      expect(retrieveMock).toHaveBeenCalledWith("sub_123");
      expect(updateMock.mock.calls[0][0].status).toBe("active");
    });

    it("una baja vieja no deshace la reactivación", async () => {
      await handleSubscriptionUpdated(subscription({ cancel_at_period_end: true }));

      expect(updateMock.mock.calls[0][0].cancel_at_period_end).toBe(false);
    });

    // El caso sin evento siguiente: `canceled` es definitivo en Stripe.
    it("no se pudo leer la fila: no degrada un plan terminado, y el reintento tampoco", async () => {
      const canceled = subscription({ status: "canceled", cancel_at_period_end: true });
      retrieveMock.mockResolvedValue(canceled);
      subLookupRow.mockReturnValueOnce(dbDown).mockReturnValue(
        localRow({ status: "completed", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true })
      );

      await expect(handleSubscriptionUpdated(canceled)).rejects.toThrow();
      expect(updateMock).not.toHaveBeenCalled();

      await handleSubscriptionUpdated(canceled);
      expect(updateMock.mock.calls[0][0].status).toBeUndefined();
    });

    it("Stripe no contesta: falla sin guardar nada", async () => {
      retrieveMock.mockRejectedValue(new Error("Stripe down"));

      await expect(handleSubscriptionUpdated(subscription())).rejects.toThrow("Stripe down");
      expect(updateMock).not.toHaveBeenCalled();
    });

    it("no se pudo guardar: falla para que Stripe reintente", async () => {
      updatedRows.mockReturnValue(dbDown as unknown as ReturnType<typeof updatedRows>);

      await expect(handleSubscriptionUpdated(subscription())).rejects.toThrow();
    });

    // Lo normal en un cobro fallido: `updated` y `payment_failed` llegan juntos y uno pierde.
    it("si otro evento cambió el estado, vuelve a leer y guarda en la misma petición", async () => {
      updatedRows.mockReturnValueOnce({ data: [], error: null });
      subLookupRow.mockReturnValueOnce(localRow()).mockReturnValue(localRow({ status: "past_due" }));

      await handleSubscriptionUpdated(subscription());

      expect(retrieveMock).toHaveBeenCalledTimes(2);
      expect(updateGuardMock.mock.calls).toEqual([["status", "active"], ["status", "past_due"]]);
    });

    it("si el estado no deja de cambiar, falla para que Stripe reintente", async () => {
      updatedRows.mockReturnValue({ data: [], error: null });

      await expect(handleSubscriptionUpdated(subscription())).rejects.toThrow();
      expect(updateGuardMock).toHaveBeenCalledWith("status", "active");
    });

    // Al revés, un final guardado entre las dos lecturas pasaría el filtro.
    it("lee la fila antes de preguntar a Stripe", async () => {
      await handleSubscriptionUpdated(subscription());

      expect(subLookupRow.mock.invocationCallOrder[0]).toBeLessThan(
        retrieveMock.mock.invocationCallOrder[0]
      );
    });

    it("la suscripción no existe aquí: contesta bien sin preguntar a Stripe", async () => {
      subLookupRow.mockReturnValue({ data: null, error: null });

      await handleSubscriptionUpdated(subscription());

      expect(retrieveMock).not.toHaveBeenCalled();
      expect(updateMock).not.toHaveBeenCalled();
    });
  });

  describe("`payment_failed`", () => {
    const failedInvoice = {
      id: "in_1",
      parent: { type: "subscription_details", subscription_details: { subscription: "sub_123" } },
    } as unknown as Stripe.Invoice;

    it.each(["past_due", "unpaid"])("sigue debiendo (%s): guarda ese estado y avisa una vez", async (status) => {
      retrieveMock.mockResolvedValue(subscription({ status }));

      await handlePaymentFailed(failedInvoice);

      expect(updateMock.mock.calls[0][0].status).toBe(status);
      expect(sendPaymentFailedEmail).toHaveBeenCalledTimes(1);
      expect(sendPaymentFailedEmail).toHaveBeenCalledWith({ to: "ana@example.com", name: "Ana" });
    });

    // Un `past_due` fijo devolvía el acceso a una suscripción ya cancelada.
    it.each(["active", "canceled"])("ya no debe (%s): guarda ese estado y no avisa", async (status) => {
      retrieveMock.mockResolvedValue(subscription({ status }));

      await handlePaymentFailed(failedInvoice);

      expect(updateMock.mock.calls[0][0].status).toBe(status);
      expect(sendPaymentFailedEmail).not.toHaveBeenCalled();
    });

    it("un plan terminado sigue terminado", async () => {
      subLookupRow.mockReturnValue(
        localRow({ status: "completed", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true })
      );
      retrieveMock.mockResolvedValue(subscription({ status: "canceled", cancel_at_period_end: true }));

      await handlePaymentFailed(failedInvoice);

      expect(updateMock.mock.calls[0][0].status).toBeUndefined();
      expect(sendPaymentFailedEmail).not.toHaveBeenCalled();
    });

    it("no se pudo guardar: falla sin avisar, y el reintento avisa una vez", async () => {
      retrieveMock.mockResolvedValue(subscription({ status: "past_due" }));
      updatedRows.mockReturnValueOnce(dbDown as unknown as ReturnType<typeof updatedRows>);

      await expect(handlePaymentFailed(failedInvoice)).rejects.toThrow();
      expect(sendPaymentFailedEmail).not.toHaveBeenCalled();

      await handlePaymentFailed(failedInvoice);
      expect(sendPaymentFailedEmail).toHaveBeenCalledTimes(1);
    });

    it("choca con `updated`, que llega a la vez: avisa sin esperar al reintento de Stripe", async () => {
      retrieveMock.mockResolvedValue(subscription({ status: "past_due" }));
      updatedRows.mockReturnValueOnce({ data: [], error: null });

      await handlePaymentFailed(failedInvoice);

      expect(sendPaymentFailedEmail).toHaveBeenCalledTimes(1);
    });

    it("no se pudo leer el contacto: falla, y el reintento avisa una vez", async () => {
      retrieveMock.mockResolvedValue(subscription({ status: "past_due" }));
      profileRow.mockReturnValueOnce(dbDown);

      await expect(handlePaymentFailed(failedInvoice)).rejects.toThrow();
      expect(sendPaymentFailedEmail).not.toHaveBeenCalled();

      await handlePaymentFailed(failedInvoice);
      expect(sendPaymentFailedEmail).toHaveBeenCalledTimes(1);
    });

    it("sin correo no hay a quién avisar: contesta bien", async () => {
      retrieveMock.mockResolvedValue(subscription({ status: "past_due" }));
      profileRow.mockReturnValue({ data: { email: null, full_name: "Ana" }, error: null });

      await handlePaymentFailed(failedInvoice);

      expect(sendPaymentFailedEmail).not.toHaveBeenCalled();
    });

    it("la suscripción no existe aquí: contesta bien, sin guardar ni avisar", async () => {
      subLookupRow.mockReturnValue({ data: null, error: null });

      await handlePaymentFailed(failedInvoice);

      expect(updateMock).not.toHaveBeenCalled();
      expect(sendPaymentFailedEmail).not.toHaveBeenCalled();
    });
  });

  describe("`deleted` por falta de pago", () => {
    const deleted = {
      id: "sub_123",
      cancellation_details: { reason: "payment_failed" },
    } as unknown as Stripe.Subscription;
    const insertResult = (error: unknown) => ({ error }) as unknown as ReturnType<typeof insertMock>;

    it("no se pudo comprobar el motivo: falla sin guardar otro ni avisar", async () => {
      involuntaryRows.mockReturnValueOnce(dbDown);

      await expect(handleSubscriptionDeleted(deleted)).rejects.toThrow();

      expect(insertMock).not.toHaveBeenCalled();
      expect(sendSubscriptionEndedEmail).not.toHaveBeenCalled();
    });

    it("no se pudo guardar el motivo: falla sin avisar, y el reintento lo guarda y avisa una vez", async () => {
      insertMock.mockReturnValueOnce(insertResult(dbDown.error));

      await expect(handleSubscriptionDeleted(deleted)).rejects.toThrow();
      expect(sendSubscriptionEndedEmail).not.toHaveBeenCalled();

      insertMock.mockReturnValueOnce(insertResult(null));
      await handleSubscriptionDeleted(deleted);
      expect(insertMock).toHaveBeenCalledTimes(2);
      expect(sendSubscriptionEndedEmail).toHaveBeenCalledTimes(1);
    });

    // `maybeSingle()` da error con dos filas: fallaría en todos los reintentos.
    it("ya tiene dos motivos: contesta bien y no añade otro", async () => {
      involuntaryRows.mockReturnValueOnce({ data: [{ id: "a" }], error: null });
      selectMaybeSingleMock.mockReturnValueOnce({ data: null, error: { code: "PGRST116" } } as { data: unknown });

      await handleSubscriptionDeleted(deleted);

      expect(insertMock).not.toHaveBeenCalled();
    });

    it("no se pudo leer el contacto: falla, y el reintento avisa una vez", async () => {
      profileRow.mockReturnValueOnce(dbDown);

      await expect(handleSubscriptionDeleted(deleted)).rejects.toThrow();
      expect(sendSubscriptionEndedEmail).not.toHaveBeenCalled();

      await handleSubscriptionDeleted(deleted);
      expect(sendSubscriptionEndedEmail).toHaveBeenCalledTimes(1);
    });

    it("la suscripción no existe aquí: contesta bien, sin motivo ni correo", async () => {
      subLookupRow.mockReturnValue({ data: null, error: null });

      await handleSubscriptionDeleted(deleted);

      expect(insertMock).not.toHaveBeenCalled();
      expect(sendSubscriptionEndedEmail).not.toHaveBeenCalled();
    });
  });
});
