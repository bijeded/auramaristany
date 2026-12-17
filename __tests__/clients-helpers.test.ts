import { describe, it, expect } from "vitest";
import { cancellationCell, filterClients, isInactive, nextChargeCell, type ClientListRow, type StatusFilter } from "@/lib/admin/clients-helpers";
import { sanitizePlainText } from "@/lib/admin/sanitize-html";
import type { SubscriptionStatus } from "@/lib/supabase/types";

const NOW = "2026-07-15";

const base: ClientListRow = {
  profile_id: "p1",
  full_name: "Ana López",
  email: "ana@example.com",
  phone: null,
  program_name: "CuarentaMás",
  variant_name: "Base",
  enrollment_date: "2026-01-01",
  current_period_end: "2026-07-01",
  price_mxn: 999,
  status: "active",
  cancel_at_period_end: false,
  completed_at: null,
  last_activity_date: NOW, // reciente por defecto
};

const rows: ClientListRow[] = [
  base,
  { ...base, profile_id: "p2", full_name: "Beatriz Ruiz", email: "bea@x.com", status: "past_due", program_name: "Strong & Fit" },
  { ...base, profile_id: "p3", full_name: "Carla Díaz", email: "carla@x.com", status: "canceled" },
];

describe("isInactive", () => {
  it("actividad más vieja que el umbral ⇒ inactivo", () => {
    expect(isInactive("2026-07-04", NOW, 10)).toBe(true); // 11 días
  });
  it("actividad exactamente en el umbral ⇒ inactivo", () => {
    expect(isInactive("2026-07-05", NOW, 10)).toBe(true); // 10 días
  });
  it("actividad reciente dentro del umbral ⇒ activo", () => {
    expect(isInactive("2026-07-06", NOW, 10)).toBe(false); // 9 días
  });
  it("nunca registró (null) ⇒ inactivo sin importar now", () => {
    expect(isInactive(null, NOW, 10)).toBe(true);
  });
});

describe("filterClients", () => {
  it("sin filtros devuelve todas las filas", () => {
    expect(filterClients(rows, { query: "", program: "Todas", status: null, now: NOW })).toHaveLength(3);
  });
  it("busca por nombre o correo, case-insensitive", () => {
    expect(filterClients(rows, { query: "bea", program: "Todas", status: null, now: NOW })).toHaveLength(1);
    expect(filterClients(rows, { query: "ANA@", program: "Todas", status: null, now: NOW })[0].profile_id).toBe("p1");
  });
  it("filtra por programa", () => {
    const r = filterClients(rows, { query: "", program: "Strong & Fit", status: null, now: NOW });
    expect(r).toHaveLength(1);
    expect(r[0].profile_id).toBe("p2");
  });
  it("filtra 'Activas' por status active", () => {
    const r = filterClients(rows, { query: "", program: "Todas", status: "Activas", now: NOW });
    expect(r.map((x) => x.profile_id)).toEqual(["p1"]);
  });
  it("filtra 'Vencidas' por past_due o unpaid", () => {
    const r = filterClients(rows, { query: "", program: "Todas", status: "Vencidas", now: NOW });
    expect(r.map((x) => x.profile_id)).toEqual(["p2"]);
  });
  it("filtra 'Canceladas' por canceled", () => {
    const r = filterClients(rows, { query: "", program: "Todas", status: "Canceladas", now: NOW });
    expect(r.map((x) => x.profile_id)).toEqual(["p3"]);
  });

  describe("'Sin actividad'", () => {
    const inactiveActive = { ...base, profile_id: "q1", status: "active" as const, last_activity_date: "2026-07-01" }; // 14 días
    const inactiveTrialing = { ...base, profile_id: "q2", status: "trialing" as const, last_activity_date: null };
    const activeRecent = { ...base, profile_id: "q3", status: "active" as const, last_activity_date: NOW };
    const inactiveCanceled = { ...base, profile_id: "q4", status: "canceled" as const, last_activity_date: "2026-01-01" };
    const set = [inactiveActive, inactiveTrialing, activeRecent, inactiveCanceled];

    it("incluye clientes active/trialing sin actividad ≥10 días (o sin registros)", () => {
      const r = filterClients(set, { query: "", program: "Todas", status: "Sin actividad", now: NOW });
      expect(r.map((x) => x.profile_id).sort()).toEqual(["q1", "q2"]);
    });
    it("excluye cancelados aunque estén inactivos", () => {
      const r = filterClients(set, { query: "", program: "Todas", status: "Sin actividad", now: NOW });
      expect(r.map((x) => x.profile_id)).not.toContain("q4");
    });
    it("excluye activos con actividad reciente", () => {
      const r = filterClients(set, { query: "", program: "Todas", status: "Sin actividad", now: NOW });
      expect(r.map((x) => x.profile_id)).not.toContain("q3");
    });
  });

  // Status que ningún filtro alcanzaba; cada opción es un solo status.
  describe("filtros de un solo status", () => {
    const trialing = { ...base, profile_id: "s1", status: "trialing" as const };
    const paused = { ...base, profile_id: "s2", status: "paused" as const };
    const incomplete = { ...base, profile_id: "s3", status: "incomplete" as const };
    const expired = { ...base, profile_id: "s4", status: "incomplete_expired" as const };
    const quietTrialing = { ...base, profile_id: "s5", status: "trialing" as const, last_activity_date: null };
    const set = [base, trialing, paused, incomplete, expired, quietTrialing, ...rows.slice(1)];
    const ids = (status: StatusFilter) =>
      filterClients(set, { query: "", program: "Todas", status, now: NOW }).map((x) => x.profile_id);

    it("'En prueba' sólo trae trialing", () => {
      expect(ids("En prueba")).toEqual(["s1", "s5"]);
    });
    it("'Pausadas' sólo trae paused", () => {
      expect(ids("Pausadas")).toEqual(["s2"]);
    });
    it("'Incompletas' trae incomplete y no incomplete_expired", () => {
      expect(ids("Incompletas")).toEqual(["s3"]);
    });
    it("'Expiradas' trae incomplete_expired y no incomplete", () => {
      expect(ids("Expiradas")).toEqual(["s4"]);
    });
    it("una trialing sin actividad sale en 'En prueba' y 'Sin actividad', no en 'Activas'", () => {
      expect(ids("En prueba")).toContain("s5");
      expect(ids("Sin actividad")).toContain("s5");
      expect(ids("Activas")).not.toContain("s5");
    });
  });

  // El `satisfies` rompe `tsc` si la unión de `types.ts` crece sin un filtro para el status nuevo.
  it("cada status que la base acepta lo alcanza algún filtro", () => {
    const ALL = {
      active: true,
      trialing: true,
      past_due: true,
      canceled: true,
      unpaid: true,
      completed: true,
      paused: true,
      incomplete: true,
      incomplete_expired: true,
    } satisfies Record<SubscriptionStatus, true>;
    const unreachable = (Object.keys(ALL) as SubscriptionStatus[]).filter((status) => {
      const row = { ...base, status };
      return !STATUS_FILTERS.some(
        (f) => filterClients([row], { query: "", program: "Todas", status: f, now: NOW }).length === 1
      );
    });
    expect(unreachable).toEqual([]);
  });

  // Cohortes aún activas, decididas con la misma derivación que el dashboard.
  describe("cohortes que están terminando", () => {
    const ultimoMes = {
      ...base, profile_id: "e1", status: "active" as const,
      completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true,
    };
    const enCancelacion = {
      ...base, profile_id: "e2", status: "active" as const,
      completed_at: null, cancel_at_period_end: true,
    };
    const viva = { ...base, profile_id: "e3", status: "active" as const };
    const yaCompletada = { ...base, profile_id: "e4", status: "completed" as const, completed_at: "2026-06-01T00:00:00Z", cancel_at_period_end: true };
    const yaCancelada = { ...base, profile_id: "e5", status: "canceled" as const, cancel_at_period_end: true };
    // `completed_at` a solas no prueba nada: filas viejas lo traen y siguen cobrando.
    const marcaHuerfana = { ...base, profile_id: "e6", status: "active" as const, completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: false };
    const set = [ultimoMes, enCancelacion, viva, yaCompletada, yaCancelada, marcaHuerfana];

    it("'Último mes' sólo trae las que tienen su final PROGRAMADO", () => {
      const r = filterClients(set, { query: "", program: "Todas", status: "Último mes", now: NOW });
      expect(r.map((x) => x.profile_id)).toEqual(["e1"]);
    });

    it("'En cancelación' sólo trae las bajas voluntarias en gracia", () => {
      const r = filterClients(set, { query: "", program: "Todas", status: "En cancelación", now: NOW });
      expect(r.map((x) => x.profile_id)).toEqual(["e2"]);
    });

    it("siguen contando como 'Activas': tienen acceso y están entrenando", () => {
      const r = filterClients(set, { query: "", program: "Todas", status: "Activas", now: NOW });
      expect(r.map((x) => x.profile_id)).toEqual(["e1", "e2", "e3", "e6"]);
    });

    // Sin estas dos pruebas el guard de `status === "active"` parecería redundante: con las dos señales,
    // `deriveCancellationState` devuelve "completing" para cualquier status.
    it("una trialing que termina NO entra en 'Último mes' (sólo active)", () => {
      const trialingTerminando = {
        ...base, profile_id: "t1", status: "trialing" as const,
        completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true,
      };
      const r = filterClients([trialingTerminando], { query: "", program: "Todas", status: "Último mes", now: NOW });
      expect(r).toEqual([]);
    });

    it("una cancelada con marca vieja tampoco entra en 'Último mes'", () => {
      const canceladaConMarca = {
        ...base, profile_id: "t2", status: "canceled" as const,
        completed_at: "2026-02-01T00:00:00Z", cancel_at_period_end: true,
      };
      const r = filterClients([canceladaConMarca], { query: "", program: "Todas", status: "Último mes", now: NOW });
      expect(r).toEqual([]);
    });

    it("los otros filtros siguen combinándose", () => {
      const r = filterClients(set, { query: "ana@", program: "CuarentaMás", status: "En cancelación", now: NOW });
      expect(r.map((x) => x.profile_id)).toEqual(["e2"]);
    });
  });
});

import { pickPrimarySubscription, type SubLike } from "@/lib/admin/clients-helpers";

describe("pickPrimarySubscription", () => {
  const mk = (o: Partial<SubLike>): SubLike => ({
    status: "active", current_period_end: null, enrollment_date: "2026-01-01", created_at: "2026-01-01T00:00:00Z", ...o,
  });
  it("devuelve null sin suscripciones", () => {
    expect(pickPrimarySubscription([])).toBeNull();
  });
  it("prefiere la activa con current_period_end más lejano", () => {
    const a = mk({ status: "active", current_period_end: "2026-07-01" });
    const b = mk({ status: "active", current_period_end: "2026-09-01" });
    expect(pickPrimarySubscription([a, b])).toBe(b);
  });
  it("si no hay activa, toma la más reciente por enrollment_date", () => {
    const a = mk({ status: "canceled", enrollment_date: "2025-01-01" });
    const b = mk({ status: "canceled", enrollment_date: "2026-01-01" });
    expect(pickPrimarySubscription([a, b])).toBe(b);
  });
  it("una activa gana a una cancelada más reciente", () => {
    const act = mk({ status: "active", current_period_end: "2026-07-01", enrollment_date: "2025-01-01" });
    const can = mk({ status: "canceled", enrollment_date: "2026-06-01" });
    expect(pickPrimarySubscription([can, act])).toBe(act);
  });
});

import { subscriptionProgressLabel } from "@/lib/admin/clients-helpers";

describe("subscriptionProgressLabel", () => {
  it("programa de término fijo muestra 'Mes N de D'", () => {
    expect(subscriptionProgressLabel(
      { months_elapsed: 3, content_ordinal: 3, content_loops: 0, rung_name: "CuarentaMás" },
      { billing_model: "fixed_term_monthly", duration_months: 6 }
    )).toBe("Mes 3 de 6");
  });
  it("programa rolling muestra el peldaño y la posición, no los meses cobrados", () => {
    expect(subscriptionProgressLabel(
      { months_elapsed: 14, content_ordinal: 2, content_loops: 0, rung_name: "Avanzado" },
      { billing_model: "rolling_monthly", duration_months: null }
    )).toBe("Avanzado · Mes 2");
  });
});

import { canDeleteClient } from "@/lib/admin/clients-helpers";

describe("canDeleteClient", () => {
  it("permite borrar si no hay suscripciones", () => {
    expect(canDeleteClient([])).toEqual({ ok: true });
  });
  it("permite borrar si todas están canceladas", () => {
    expect(canDeleteClient([{ status: "canceled" }, { status: "canceled" }])).toEqual({ ok: true });
  });
  it("bloquea si hay una activa", () => {
    const r = canDeleteClient([{ status: "canceled" }, { status: "active" }]);
    expect(r.ok).toBe(false);
    expect(r.reason).toBeTruthy();
  });
  it("bloquea si hay past_due o unpaid", () => {
    expect(canDeleteClient([{ status: "past_due" }]).ok).toBe(false);
    expect(canDeleteClient([{ status: "unpaid" }]).ok).toBe(false);
  });

  // `completed` es terminal: tratarla viva impediría borrar a la cliente para siempre.
  it("permite borrar si la única suscripción terminó", () => {
    expect(canDeleteClient([{ status: "completed" }])).toEqual({ ok: true });
    expect(canDeleteClient([{ status: "completed" }, { status: "canceled" }]).ok).toBe(true);
  });

  it("sigue bloqueando si además hay una que paga", () => {
    expect(canDeleteClient([{ status: "completed" }, { status: "active" }]).ok).toBe(false);
  });

  // `incomplete_expired` murió sin cobrar y es final: el mismo caso que `completed`.
  it("permite borrar si la suscripción expiró sin llegar a cobrar", () => {
    expect(canDeleteClient([{ status: "incomplete_expired" }])).toEqual({ ok: true });
  });

  // Pueden volver a cobrar: hay algo real que cancelar en Stripe.
  it.each(["paused", "incomplete"] as const)("%s sigue bloqueando el borrado", (status) => {
    expect(canDeleteClient([{ status }]).ok).toBe(false);
  });
});

import { clientsToCSV, statusBadge } from "@/lib/admin/clients-helpers";
import { parseStatusFilter, STATUS_FILTERS, parseProgramFilter, buildClientFilterQuery } from "@/lib/admin/clients-helpers";

// La base acepta nueve status; un mapa sin fallback dejó el listado entero en blanco con un `paused`.
describe("statusBadge", () => {
  it("los tres status que la base permite y la UI no modelaba tienen etiqueta", () => {
    expect(statusBadge("paused").label).toBe("Pausada");
    expect(statusBadge("incomplete").label).toBe("Incompleta");
    expect(statusBadge("incomplete_expired").label).toBe("Expirada");
  });

  it("los seis de siempre no cambian", () => {
    expect(statusBadge("active").label).toBe("Activa");
    expect(statusBadge("trialing").label).toBe("Prueba");
    expect(statusBadge("past_due").label).toBe("Pago fallido");
    expect(statusBadge("unpaid").label).toBe("Impaga");
    expect(statusBadge("canceled").label).toBe("Cancelada");
    expect(statusBadge("completed").label).toBe("Completada");
  });

  it("un status que nadie previó se pinta con su propio nombre, sin tirar la tabla", () => {
    const badge = statusBadge("algo_que_stripe_invente_en_2027");
    expect(badge.label).toBe("algo_que_stripe_invente_en_2027");
    expect(badge.bg).toBeTruthy();
    expect(badge.color).toBeTruthy();
  });
});

describe("clientsToCSV", () => {
  it("incluye encabezado y una fila por cliente", () => {
    const csv = clientsToCSV([base]);
    const lines = csv.split("\n");
    expect(lines[0]).toBe("Nombre,Email,Programa,Variante,Estado,Inscripción,Último acceso");
    expect(lines[1]).toBe("Ana López,ana@example.com,CuarentaMás,Base,Activa,2026-01-01,2026-07-15");
  });

  // La fecha cruda: la etiqueta relativa caduca y una hoja de cálculo ordena por fecha.
  it("exporta la fecha cruda de último acceso, no la etiqueta relativa", () => {
    const csv = clientsToCSV([{ ...base, last_activity_date: "2026-06-24" }]);
    expect(csv.split("\n")[1].split(",")[6]).toBe("2026-06-24");
  });

  it("un cliente que nunca registró actividad exporta la celda vacía", () => {
    const csv = clientsToCSV([{ ...base, last_activity_date: null }]);
    expect(csv.split("\n")[1].split(",")[6]).toBe("");
  });
  it("escapa comas y comillas envolviendo en comillas dobles", () => {
    const csv = clientsToCSV([{ ...base, full_name: 'Díaz, "La" Ana' }]);
    expect(csv.split("\n")[1].startsWith('"Díaz, ""La"" Ana",')).toBe(true);
  });
  it("traduce el status a etiqueta en español", () => {
    const csv = clientsToCSV([{ ...base, status: "past_due" }]);
    expect(csv.split("\n")[1]).toContain("Pago fallido");
  });
  it("la suscripción terminada tiene su propia etiqueta", () => {
    const csv = clientsToCSV([{ ...base, status: "completed" }]);
    expect(csv.split("\n")[1]).toContain("Completada");
  });

  // Sin fallback, la columna Estado quedaba vacía y el CSV salía plausible y equivocado.
  it("un status que la base permite pero la UI no modelaba no deja la celda vacía", () => {
    const csv = clientsToCSV([{ ...base, status: "paused" }]);
    const estado = csv.split("\n")[1].split(",")[4];
    expect(estado).toBe("Pausada");
  });
});


// El listado anunciaba "Próximo cobro" de suscripciones ya canceladas en Stripe.
describe("nextChargeCell", () => {
  const sub = {
    status: "active" as const,
    cancel_at_period_end: false,
    current_period_end: "2026-09-29T15:00:00Z",
    price_mxn: 999,
  };

  it("un periodo que termina a las 19:00 en México conserva su fecha", () => {
    const evening = { ...sub, current_period_end: "2026-02-06T01:00:00Z" };
    expect(nextChargeCell(evening).value).toBe("5 feb 2026 · $999");
  });

  it("una suscripción viva anuncia su próximo cobro con importe", () => {
    expect(nextChargeCell(sub)).toEqual({
      kind: "charge",
      label: "Próximo cobro",
      value: "29 sep 2026 · $999",
    });
  });

  it("una terminada dice cuándo se le acaba el acceso, sin importe", () => {
    expect(nextChargeCell({ ...sub, status: "completed" })).toEqual({
      kind: "ending",
      label: "Acceso hasta",
      value: "29 sep 2026",
    });
  });

  it("una que está terminando su último mes tampoco anuncia cobro", () => {
    expect(nextChargeCell({ ...sub, cancel_at_period_end: true })).toEqual({ kind: "ending", label: "Acceso hasta", value: "29 sep 2026" });
  });

  it("una baja voluntaria en su periodo de gracia, igual", () => {
    expect(nextChargeCell({ ...sub, cancel_at_period_end: true })).toEqual({
      kind: "ending",
      label: "Acceso hasta",
      value: "29 sep 2026",
    });
  });

  it("sin fecha de periodo no se inventa nada", () => {
    expect(nextChargeCell({ ...sub, current_period_end: null }).value).toBe("—");
  });

  // Estado por estado: una cancelada conserva su `current_period_end`.
  it.each(["active", "trialing", "past_due"] as const)("%s sí anuncia cobro", (status) => {
    expect(nextChargeCell({ ...sub, status }).kind).toBe("charge");
  });

  it.each(["completed", "canceled", "unpaid"] as const)("%s no anuncia ningún cobro", (status) => {
    const cell = nextChargeCell({ ...sub, status });
    expect(cell.kind).toBe("ending");
    expect(cell.value).not.toContain("$");
  });

  // `completed_at` a solas no silencia el cobro. Se pasa en una variable para que llegue a la función
  // sin declararlo en su firma, como hacen los llamadores reales.
  it("una marca de completado huérfana NO silencia el cobro", () => {
    const conMarcaHuerfana = { ...sub, completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: false };
    expect(nextChargeCell(conMarcaHuerfana)).toEqual({
      kind: "charge",
      label: "Próximo cobro",
      value: "29 sep 2026 · $999",
    });
  });

  it("con la cancelación de verdad programada sí calla el cobro", () => {
    const conCancelacionReal = { ...sub, completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true };
    expect(nextChargeCell(conCancelacionReal)).toEqual({
      kind: "ending",
      label: "Acceso hasta",
      value: "29 sep 2026",
    });
  });
});


// El valor entra por la URL: cualquiera puede escribir lo que quiera.
describe("parseStatusFilter", () => {
  it("acepta cada etiqueta válida, incluidas las dos nuevas", () => {
    for (const f of STATUS_FILTERS) {
      expect(parseStatusFilter(f)).toBe(f);
    }
    expect(parseStatusFilter("Último mes")).toBe("Último mes");
    expect(parseStatusFilter("En cancelación")).toBe("En cancelación");
  });

  // D22 — "Pausadas" era aquí el ejemplo de valor inventado; ya es un filtro.
  it("un enlace a ?status=Pausadas llega al estado", () => {
    expect(parseStatusFilter("Pausadas")).toBe("Pausadas");
  });

  it("un valor inventado no llega al estado: se ignora", () => {
    expect(parseStatusFilter("Pausada")).toBeNull();
    expect(parseStatusFilter("'; drop table subscriptions; --")).toBeNull();
  });

  it("sin parámetro no filtra", () => {
    expect(parseStatusFilter(undefined)).toBeNull();
    expect(parseStatusFilter("")).toBeNull();
  });

  // Next puede entregar el mismo parámetro repetido como arreglo.
  it("tolera que llegue repetido", () => {
    expect(parseStatusFilter(["Activas", "Canceladas"])).toBe("Activas");
    expect(parseStatusFilter([])).toBeNull();
  });
});

// Los nombres salen de los datos: la lista válida la da quien llama.
describe("parseProgramFilter", () => {
  const programs = ["Todas", "CuarentaMás", "Fuerza & Movilidad"];

  it("acepta un programa que existe", () => {
    expect(parseProgramFilter("CuarentaMás", programs)).toBe("CuarentaMás");
  });

  it("lo desconocido, vacío o ausente cae a Todas", () => {
    expect(parseProgramFilter("NoExiste", programs)).toBe("Todas");
    expect(parseProgramFilter("", programs)).toBe("Todas");
    expect(parseProgramFilter(undefined, programs)).toBe("Todas");
    expect(parseProgramFilter(null, programs)).toBe("Todas");
  });

  it("con varios valores toma el primero", () => {
    expect(parseProgramFilter(["CuarentaMás", "NoExiste"], programs)).toBe("CuarentaMás");
  });
});

// D24 — el filtro vive en la URL; esto es lo único que la escribe.
describe("buildClientFilterQuery", () => {
  it("escribe ambos filtros", () => {
    const q = new URLSearchParams(buildClientFilterQuery({ status: "Activas", program: "CuarentaMás" }, ""));
    expect(q.get("status")).toBe("Activas");
    expect(q.get("program")).toBe("CuarentaMás");
  });

  it("sin filtro quita el parámetro y deja el otro", () => {
    const q = new URLSearchParams(
      buildClientFilterQuery({ status: null, program: "CuarentaMás" }, "status=Activas&program=Otro")
    );
    expect(q.has("status")).toBe(false);
    expect(q.get("program")).toBe("CuarentaMás");
    expect(buildClientFilterQuery({ status: null, program: "Todas" }, "status=Activas&program=X")).toBe("");
  });

  it("conserva parámetros ajenos", () => {
    const q = new URLSearchParams(buildClientFilterQuery({ status: "Activas", program: "Todas" }, "foo=1"));
    expect(q.get("foo")).toBe("1");
  });

  it("acentos, espacios y & sobreviven la ida y vuelta", () => {
    const q = new URLSearchParams(
      buildClientFilterQuery({ status: "En cancelación", program: "Fuerza & Movilidad" }, "")
    );
    expect(parseStatusFilter(q.get("status") ?? undefined)).toBe("En cancelación");
    expect(parseProgramFilter(q.get("program"), ["Todas", "Fuerza & Movilidad"])).toBe("Fuerza & Movilidad");
  });
});

// `cancel_at_period_end` lo traen tres poblaciones y sólo una es baja: cada una tiene su prueba
// negativa (ADR 0003, 0004).
describe("cancellationCell", () => {
  const churned = {
    status: "canceled" as const,
    completed_at: null,
    cancel_at_period_end: true,
  };

  it("una baja de verdad se anuncia con la MISMA insignia del listado", () => {
    const cell = cancellationCell(churned, null);
    expect(cell).not.toBeNull();
    expect(cell!.badge).toEqual(statusBadge("canceled"));
  });

  it("una graduada NO es una baja", () => {
    expect(
      cancellationCell(
        { status: "completed", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
        null
      )
    ).toBeNull();
  });

  it("su último mes pagado tampoco: sigue entrenando", () => {
    expect(
      cancellationCell(
        { status: "active", completed_at: "2026-07-01T00:00:00Z", cancel_at_period_end: true },
        null
      )
    ).toBeNull();
  });

  it("ni el periodo de gracia: canceló pero todavía tiene acceso", () => {
    expect(
      cancellationCell({ status: "active", completed_at: null, cancel_at_period_end: true }, null)
    ).toBeNull();
  });

  it("una suscripción viva y corriente no pinta nada", () => {
    expect(
      cancellationCell({ status: "active", completed_at: null, cancel_at_period_end: false }, null)
    ).toBeNull();
  });

  it("el motivo sale de la tabla única de etiquetas", () => {
    expect(cancellationCell(churned, { reason: "no_tengo_tiempo", detail: null })!.reason).toBe(
      "No tengo tiempo"
    );
  });

  it("cuando la cliente escribió algo, se lee junto a la etiqueta", () => {
    const cell = cancellationCell(churned, { reason: "otro", detail: "Me mudé de ciudad" });
    expect(cell!.reason).toContain("Otro");
    expect(cell!.reason).toContain("Me mudé de ciudad");
  });

  // Declinar es una respuesta, distinta de no haber contestado.
  it("'prefiero no decir' no es lo mismo que no haber contestado", () => {
    const declined = cancellationCell(churned, { reason: "prefiero_no_decir", detail: null })!.reason;
    const missing = cancellationCell(churned, null)!.reason;
    expect(declined).toBe("Prefiero no decir");
    expect(missing).toBe("Sin motivo registrado");
    expect(declined).not.toBe(missing);
  });

  it("un pago fallido se lee como su motivo, sin insignia aparte", () => {
    const cell = cancellationCell(churned, { reason: "pago_fallido", detail: null })!;
    expect(cell.reason).toBe("Pago fallido");
    expect(cell.badge).toEqual(statusBadge("canceled"));
  });

  it("un motivo que el código todavía no conoce se enseña crudo", () => {
    expect(cancellationCell(churned, { reason: "se_mudo", detail: null })!.reason).toBe("se_mudo");
  });

  // Regla 18. Parte del valor tal como queda guardado: con texto limpio pasaría igual con el defecto.
  it("lo que la cliente escribió se lee como lo escribió, no en entidades", () => {
    const stored = sanitizePlainText('Me mudé & ya no me "convence"');
    const cell = cancellationCell(churned, { reason: "otro", detail: stored })!;
    expect(cell.reason).toContain('Me mudé & ya no me "convence"');
    expect(cell.reason).not.toContain("&amp;");
    expect(cell.reason).not.toContain("&quot;");
  });

  it("un detalle vacío no ensucia la etiqueta", () => {
    expect(cancellationCell(churned, { reason: "otro", detail: "   " })!.reason).toBe("Otro");
  });
});
