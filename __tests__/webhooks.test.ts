import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Mocks ---
// insert ahora soporta el encadenado .select("id").single() (handleCheckoutCompleted
// necesita el id de la sub recién creada para registrar su primer invoice).
const insertSingleMock = vi.fn(() => ({ data: { id: "db-sub-new" }, error: null }));
const insertMock = vi.fn((_payload: Record<string, unknown>) => ({
  select: () => ({ single: insertSingleMock }),
}));
// upsert(...).select("id") devuelve las filas REALMENTE insertadas: con
// ignoreDuplicates, un conflicto devuelve []. Es lo que distingue una factura
// nueva de una redelivery de Stripe, y lo que decide si se avanza o no.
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
// update().eq() se encadena hasta tres veces (id + guarda optimista sobre
// months_elapsed y content_ordinal) y termina en .select() o .maybeSingle().
const updatedRows = vi.fn((): { data: unknown[]; error: unknown } => ({
  data: [{ id: "db-sub-1" }],
  error: null,
}));
const updateEqChain: Record<string, unknown> = {};
Object.assign(updateEqChain, {
  error: null,
  eq: () => updateEqChain,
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
/**
 * `.single()` como el cliente real: sin fila devuelve un error (PGRST116), no un
 * `null` limpio. Es toda la diferencia con `.maybeSingle()`.
 */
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
} = {
  eq: () => selectChain,
  single: () => singleRow(),
  maybeSingle: selectMaybeSingleMock,
};
const selectMock = vi.fn(() => selectChain);

// La fila de la suscripción que lee `handleSubscriptionDeleted` ANTES de
// decidir el final: terminó o se fue.
const subLookupRow = vi.fn((): { data: unknown; error: unknown } => ({
  data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: null, cancel_at_period_end: false },
  error: null,
}));

// Currículo y escalera: los lee el avance del puntero de contenido. Se sirven
// por tabla porque el avance necesita el mapeo de DOS variantes (el peldaño
// actual y el siguiente) y el `ladder_next_variant_id` del actual.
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

// ¿Está ya registrada la factura? Lo pregunta la renovación antes de hablar con
// Stripe. Por defecto, no: es una factura nueva.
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
      // La lectura del final (`status` y `completed_at`) tiene su propia fila; las
      // demás lecturas de la suscripción comparten la otra.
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

// La renovación registra la factura y avanza la suscripción en UNA llamada a
// `record_invoice_and_advance` (023). `data: false` = factura ya registrada.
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
  invoiceRecord,
} from "@/lib/webhooks/stripe-handlers";
import { sendSubscriptionEndedEmail, sendWelcomeEmail } from "@/lib/email/send";
import type Stripe from "stripe";

describe("invoiceRecord", () => {
  // Una sola traducción factura de Stripe → fila de `invoices`: la usan el
  // registro del primer invoice y el de renovación. Dos copias harían que la
  // misma factura quedara distinta según el evento que la registró.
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
      invoice_date: "2025-06-08",
    });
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
    // 19:00 del 4 de junio en México; en UTC ya es día 5. El evento se procesa
    // dos días después, en un reintento: cuenta el día en que empezó, no ése.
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

  // D16. Registrar la factura y avanzar eran dos escrituras con su propio
  // commit, y la guarda de idempotencia es "la factura se registró ahora":
  // cualquier fallo entre las dos dejaba la factura registrada, y cada
  // reintento de Stripe se paraba en la guarda. El mes se perdía para siempre.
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
    expect(args.p_invoice_date).toBe("2025-06-08");
  });

  // La guarda optimista vive ahora en la función: sin los valores que se
  // leyeron no puede detectar que otra factura se adelantó.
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
    // Dos copias a la vez: ninguna encuentra la factura al preguntar, y la
    // función de la BD es quien decide cuál cuenta. Una redelivery que
    // avanzara le SALTARÍA un mes de entrenamiento sin dejar rastro.
    rpcResult.mockReturnValue({ data: false, error: null });

    await expect(handleInvoicePaid(renewalInvoice())).resolves.toBeUndefined();
    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(upsertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  // Un error de la función (incluida la guarda optimista perdida) ya deshizo
  // también la factura: relanzar es lo que hace que el reintento de Stripe la
  // procese de nuevo desde el estado actual.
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
    // Complementario del test de congelación, y el que fija la convención de
    // `monthsElapsed`: si se pasara el valor ya incrementado, esta cliente se
    // congelaría en la posición 5 y no vería nunca el sexto y último mes que
    // pagó. Con `months_elapsed: 5` y duración 6 TIENE que avanzar a la 6.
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

  // La función sólo puede escribir lo que recibe: fijar el conjunto de
  // argumentos es fijar que `program_variant_id` (lo que compró, su vínculo con
  // el precio de Stripe) y el `status` de la suscripción no se tocan nunca.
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
    // Entrar directo a cualquier nivel es el caso normal: Aura evalúa fuera de
    // la plataforma y manda a la cliente al peldaño que le toca. Y la primera
    // posición no es un 1 fijo: es la más baja que existe en el currículo.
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
    } as unknown as Stripe.Subscription;

    await handleSubscriptionUpdated(subscription);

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
    selectMaybeSingleMock.mockReturnValue({ data: { id: "existing-row" } });
    await handleSubscriptionDeleted(deletedEvent("payment_failed"));
    expect(insertMock).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// L2c — un plazo fijo termina de verdad.
//
// Hasta ahora `shouldComplete` escribía una fecha y nada más: no tocaba el
// estado y no cancelaba en Stripe. Como los diez precios son mensuales
// recurrentes, a una cliente de CuarentaMás se le cobraba el mes 7, el 8 y los
// siguientes contra un contenido que se acabó en el 6.
// ---------------------------------------------------------------------------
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

  // El desfase exacto. Stripe cobra por adelantado y el checkout siembra
  // `months_elapsed: 1`, así que se llega a 6 al EMPEZAR el sexto mes. Cancelar
  // en ese momento —pero a fin de periodo— deja que el mes ya pagado se juegue
  // entero y mata la factura del séptimo. Cancelar ya le cortaría un mes que
  // pagó; esperar a la siguiente factura se lo cobraría.
  it("la factura que lleva al mes 6 de 6 programa la cancelación a fin de periodo", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);

    await handleInvoicePaid(renewalInvoice());

    expect(stripeUpdateMock).toHaveBeenCalledWith("sub_123", { cancel_at_period_end: true });
  });

  // Las dos señales se escriben juntas. Sin espejar aquí la bandera, cada fila
  // que termina pasaría por una ventana en la que la pantalla aún no sabe que
  // está cancelada, y los lectores exigen las dos. `p_complete` es UNA bandera
  // que escribe `completed_at` y `cancel_at_period_end` a la vez (023): no hay
  // forma de pasar una sin la otra.
  it("espeja también cancel_at_period_end, sin dejar ventana", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);

    await handleInvoicePaid(renewalInvoice());

    expect(rpcArgs().p_complete).toBe(true);
  });

  // La cancelación en Stripe va ANTES de la guarda de idempotencia (regla 16):
  // si fuera después y fallara, el reintento encontraría la factura registrada
  // y no la programaría nunca.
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
    // El estado es lo que retira el contenido: escribirlo aquí le quitaría el
    // mes que acaba de pagar. Lo escribe el borrado, al terminar el periodo.
    // (`p_status` es el de la FACTURA; la función no recibe estado de la
    // suscripción.)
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

  // Si Stripe falla, la ruta responde 500 y Stripe reintenta. Por eso la
  // llamada va ANTES de la guarda de idempotencia: puesta después, el reintento
  // vería la factura ya registrada, volvería sin hacer nada, y la cancelación
  // no se programaría jamás — el mes 7 cobrado en silencio.
  it("si Stripe falla se relanza, para que el reintento pueda programarla", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);
    stripeUpdateMock.mockRejectedValue(new Error("stripe caído"));

    await expect(handleInvoicePaid(renewalInvoice())).rejects.toThrow();
    // Nada se escribió: la factura no quedó registrada, así que el reintento
    // vuelve a entrar por el camino completo.
    expect(rpcMock).not.toHaveBeenCalled();
    expect(upsertMock).not.toHaveBeenCalled();
  });

  // En el mes 5 de 6, CUALQUIER factura repetida se contaba como la sexta: se
  // programaba el fin en Stripe y, acto seguido, la base la reconocía como
  // repetida y no guardaba nada. La cliente perdía el mes 6 y, sin
  // `completed_at`, el borrado la registraba como baja.
  it("una factura ya registrada en el mes 5 de 6 no programa el fin", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue(fixedTermSub(5) as any);
    invoiceLookup.mockReturnValue({ data: { id: "inv-5" }, error: null });
    rpcResult.mockReturnValue({ data: false, error: null });

    await expect(handleInvoicePaid(renewalInvoice())).resolves.toBeUndefined();

    expect(stripeUpdateMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  // Con la factura primero, entre las dos lecturas cabe el registro de la otra
  // copia: no la encontraría, leería el mes 5 ya avanzado y programaría el fin.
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

  // La consulta de arriba no cubre esto: la factura es nueva. Programar otra vez
  // el fin de una suscripción que Stripe ya borró daría 400 en cada reintento.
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

  // Stripe reentrega. Sin esta guarda, la segunda entrega convertiría en "se
  // fue" a quien terminó, y con ello le quitaría el portal graduado.
  it("un estado ya completed no se degrada en una redelivery", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "completed", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await handleSubscriptionDeleted(deletedEvent());

    const statuses = updateMock.mock.calls.map((c) => c[0].status);
    expect(statuses).not.toContain("canceled");
  });

  // Sin el 500, un CHECK que rechace `completed` —el caso mientras la migración
  // 017 no esté aplicada— dejaría la fila en `active` con la suscripción ya
  // cancelada en Stripe: contenido completo, gratis y para siempre, en silencio.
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
    // El correo cuelga de resolver el contacto por la suscripción.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    selectEqSingleMock.mockReturnValue({ data: { profiles: { email: "ana@example.com", full_name: "Ana" } } } as any);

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

  // Stripe manda `canceled` en el update que acompaña al borrado. Espejarlo sin
  // mirar borraría el `completed` que acaba de escribir el otro handler, y con
  // él el portal graduado de la cliente.
  it("no espeja el estado de Stripe sobre una fila ya completed", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "completed", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await handleSubscriptionUpdated({
      id: "sub_123",
      status: "canceled",
      cancel_at_period_end: true,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    } as unknown as Stripe.Subscription);

    const payload = updateMock.mock.calls[0]?.[0];
    expect(payload?.status).toBeUndefined();
    // El periodo sí se refresca: es información, no una degradación.
    expect(payload?.current_period_end).toBeTruthy();
  });

  // Stripe emite `updated` (status canceled) a la vez que el borrado y no
  // garantiza el orden. Si llega primero, la fila aún está en `active` con
  // `completed_at`: espejar ahí grabaría que se fue quien terminó, y le quitaría
  // el portal graduado hasta que llegara el borrado —o para siempre si no llega.
  it("no graba canceled sobre una fila que está terminando, aunque llegue antes que el borrado", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await handleSubscriptionUpdated({
      id: "sub_123",
      status: "canceled",
      cancel_at_period_end: true,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    } as unknown as Stripe.Subscription);

    expect(updateMock.mock.calls[0][0].status).toBeUndefined();
  });

  // La guarda es estrecha a propósito: el último mes sigue siendo un mes normal
  // y sus otros estados se espejan igual.
  it("durante el último mes los demás estados sí se espejan", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
      error: null,
    });

    await handleSubscriptionUpdated({
      id: "sub_123",
      status: "past_due",
      cancel_at_period_end: true,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    } as unknown as Stripe.Subscription);

    expect(updateMock.mock.calls[0][0].status).toBe("past_due");
  });

  it("una fila normal sí espeja el estado", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: null, cancel_at_period_end: false },
      error: null,
    });

    await handleSubscriptionUpdated({
      id: "sub_123",
      status: "past_due",
      cancel_at_period_end: false,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    } as unknown as Stripe.Subscription);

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

  // El veredicto del borrado depende de `cancel_at_period_end`. Espejarla a
  // ciegas —un evento que la reporte en false, una edición en el dashboard—
  // volvería a partir el estado que la derivación única junta, y grabaría que
  // se fue quien terminó.
  it("no baja cancel_at_period_end sobre una fila que está terminando", async () => {
    subLookupRow.mockReturnValue({
      data: {
        id: "db-sub-1", profile_id: "p-1", status: "active",
        completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true,
      },
      error: null,
    });

    await handleSubscriptionUpdated({
      id: "sub_123",
      status: "active",
      cancel_at_period_end: false,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    } as unknown as Stripe.Subscription);

    expect(updateMock.mock.calls[0][0].cancel_at_period_end).toBeUndefined();
  });

  it("una baja voluntaria normal sí la espeja en los dos sentidos", async () => {
    subLookupRow.mockReturnValue({
      data: { id: "db-sub-1", profile_id: "p-1", status: "active", completed_at: null, cancel_at_period_end: true },
      error: null,
    });

    await handleSubscriptionUpdated({
      id: "sub_123",
      status: "active",
      cancel_at_period_end: false,
      items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
    } as unknown as Stripe.Subscription);

    expect(updateMock.mock.calls[0][0].cancel_at_period_end).toBe(false);
  });
});

// Un fallo de la base no es una respuesta. Darlo por "no existe" o por "hecho"
// contesta 200, Stripe no reenvía nunca y el error de un momento se queda para
// siempre. Lanzar es lo que hace que Stripe reintente.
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

    // El reintento puede llegar horas después. Los eventos de ese rato no
    // encontraron fila que actualizar, así que nadie más corregiría el estado:
    // guardada como `active`, conservaría el acceso gratis y para siempre.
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

    // El reintento entra por "ya existía" y no manda nada: si la bienvenida
    // fuera después del pago, este fallo la perdería.
    it("falla el registro del primer pago: la bienvenida ya salió, una vez", async () => {
      upsertMock.mockReturnValueOnce({ error: { message: "timeout" }, select: () => upsertInsertedRows() } as never);

      await expect(handleCheckoutCompleted(session)).rejects.toThrow();

      expect(sendWelcomeEmail).toHaveBeenCalledTimes(1);
    });

    // Registrada aquí, una renovación parecería ya procesada y su mes no se
    // contaría nunca.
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

    // `updated` copia una foto: reintentar una vieja podría pisar una nueva.
    // Queda como estaba a propósito (D44).
    it("`updated` sigue escribiendo aunque no pueda leer la fila", async () => {
      subLookupRow.mockReturnValueOnce(dbDown);

      await handleSubscriptionUpdated({
        id: "sub_123",
        status: "active",
        cancel_at_period_end: false,
        items: { data: [{ current_period_start: 1749340800, current_period_end: 1751932800 }] },
      } as unknown as Stripe.Subscription);

      expect(updateMock).toHaveBeenCalledTimes(1);
    });
  });
});
