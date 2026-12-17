import {
  getActiveSubscriptions,
  getCancellationReasonsAllTime,
  getChurnByVariantAllTime,
  getPaidInvoices,
  getPastDueCount,
  getRecentPayments,
  getRevenueByVariantAllTime,
} from "@/lib/admin/finance-queries";
import {
  computeMRR,
  computeRenewalsWithinDays,
  countWithShare,
  groupCancellationReasons,
  groupChurnByVariant,
  groupClientsByVariant,
  partitionByOutcome,
  groupRevenueByMonth,
  groupRevenueByVariant,
  orderRevenueByClientsOrder,
  formatMXN,
} from "@/lib/admin/finance-helpers";
import { RevenueBarChart } from "@/components/admin/RevenueBarChart";
import { VariantBarList } from "@/components/admin/VariantBarList";
import Link from "next/link";
import { paymentStatusBadge } from "@/lib/admin/payment-status";
import { requireAdminPage } from "@/lib/admin/auth";
import { COHORT_FILTER } from "@/lib/admin/clients-helpers";
import { dayLabel } from "@/lib/admin/date-helpers";
import { PLATFORM_TIME_ZONE, mexicoDay, storedDay } from "@/lib/calendar-day";

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ background: "#fff", border: "1px solid var(--gris-linea)", borderRadius: 14, padding: 20, ...style }}>
      {children}
    </div>
  );
}

function Kpi({ label, value, sub, danger, accent, href }: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  danger?: boolean;
  /**
   * Color del numeral: verde para quien se gradúa, ámbar para quien se va. Tokens `-text`: los
   * de fondo no llegan al 3:1 de una cifra grande.
   */
  accent?: string;
  href?: string;
}) {
  const hue = danger ? "var(--error)" : accent;
  return (
    <Card>
      <div className="font-body" style={{ fontWeight: 500, fontSize: 12.5, marginBottom: 10, color: "var(--gris-texto)" }}>{label}</div>
      {/* El acento sólo en el numeral de 30px; a 12px no da contraste, y la etiqueta ya dice el estado. */}
      <span className="font-head" style={{ fontSize: 30, fontWeight: 600, color: hue ?? "var(--negro)" }}>{value}</span>
      {sub && (
        <div className="font-body" style={{ marginTop: 8, fontSize: 12, color: "var(--gris-texto)" }}>
          {href ? <a href={href} style={{ color: "inherit", textDecoration: "none" }}>{sub}</a> : sub}
        </div>
      )}
    </Card>
  );
}

/**
 * Ventana rodante de las tarjetas de cohorte, en días. No mes calendario: lo ya renovado sale del
 * conjunto, así que un mes calendario decaería a cero cada fin de mes.
 */
const HORIZON_DAYS = 7;

/**
 * Enlace a la cohorte en el listado, con la etiqueta de `COHORT_FILTER`. El listado no aplica la
 * ventana de 7 días, así que puede traer más filas: por eso "Ver todas".
 */
function cohortHref(label: string): string {
  return `/admin/clients?status=${encodeURIComponent(label)}`;
}

export default async function AdminDashboardPage() {
  await requireAdminPage();
  const now = new Date();
  const [activeSubs, invoices, pastDue, recent, variantInvoices, churnSubs, reasonSurveys] =
    await Promise.all([
      getActiveSubscriptions(),
      getPaidInvoices(12),
      getPastDueCount(),
      getRecentPayments(10),
      getRevenueByVariantAllTime(),
      getChurnByVariantAllTime(),
      getCancellationReasonsAllTime(),
    ]);

  // Una partición, de la que cuelgan las tres tarjetas de ventana (regla 13).
  const { billing, completing, cancelling } = partitionByOutcome(activeSubs);

  // MRR sólo de `billing`: lo que está terminando no volverá a cobrar (regla 14).
  const mrr = computeMRR(billing);

  // Las tres sobre la misma ventana de 7 días.
  const renewals = computeRenewalsWithinDays(billing, HORIZON_DAYS, now);
  const ending = computeRenewalsWithinDays(completing, HORIZON_DAYS, now);
  const cancellations = computeRenewalsWithinDays(cancelling, HORIZON_DAYS, now);

  const byMonth = groupRevenueByMonth(invoices, 12, now);
  // Headcount sobre todas las activas, también las que terminan: siguen entrenando (regla 14).
  const clientsByVariant = groupClientsByVariant(activeSubs);

  // Ingreso histórico, en el orden de la tarjeta de clientes; pueden diferir en miembros (ADR 0004).
  const revenueByVariant = orderRevenueByClientsOrder(
    groupRevenueByVariant(variantInvoices),
    clientsByVariant
  );
  const revenueTotal = revenueByVariant.reduce((sum, r) => sum + r.total, 0);

  // Cada carta de fuga sale de su consulta y no se cuadran: la encuesta se escribe al decidir irse
  // y la baja se cuenta al irse (gracia, `unpaid`). Ver ADR 0006.
  const churnByVariant = groupChurnByVariant(churnSubs);
  const cancellationReasons = groupCancellationReasons(reasonSurveys);
  const dayMonth = now.toLocaleDateString("es-MX", { day: "numeric", month: "long", timeZone: PLATFORM_TIME_ZONE }); // "16 de junio"
  const dateLabel = `${dayMonth}, ${mexicoDay(now).slice(0, 4)}`; // "16 de junio, 2026"

  return (
    <div style={{ padding: "28px 32px 40px", maxWidth: 1000 }}>
      <h1 className="font-head" style={{ fontSize: 26, fontWeight: 700, marginBottom: 4 }}>Dashboard</h1>
      <p className="font-body" style={{ color: "var(--gris-texto)", fontSize: 13, marginBottom: 20 }}>{dateLabel}</p>

      {/* Grid de pistas de 288px: 3+3 en escritorio, 2+2+2 en tableta, 1 en móvil. 288 y no 300: tres de 300 más el hueco no caben en los 936px útiles. */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(288px, 1fr))",
          gap: 16,
          marginBottom: 18,
          alignItems: "stretch",
        }}
      >
        <Kpi label="Ingreso mensual recurrente" value={formatMXN(mrr)} sub={<em style={{ fontStyle: "italic" }}>*Estimado</em>} />
        <Kpi label="Suscripciones activas" value={String(activeSubs.length)} />
        <Kpi label="Renuevan (próx. 7 días)" value={String(renewals.count)} sub={formatMXN(renewals.amount)} />
        {/* Graduarse no es una baja: verde, distinta de la de al lado. */}
        <Kpi
          label="Terminan (próx. 7 días)"
          value={String(ending.count)}
          accent="var(--exito-text)"
          sub="Ver todas →"
          href={cohortHref(COHORT_FILTER.completing)}
        />
        <Kpi
          label="Cancelaciones (próx. 7 días)"
          value={String(cancellations.count)}
          accent="var(--ambar)"
          sub="Ver todas →"
          href={cohortHref(COHORT_FILTER.cancelling)}
        />
        <Kpi label="Requieren atención" value={String(pastDue)} danger sub="Ver clientes →" href="/admin/clients" />
      </div>

      {/* Ingresos por mes */}
      <Card style={{ marginBottom: 18 }}>
        <h3 className="font-head" style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>Ingresos por mes</h3>
        <RevenueBarChart data={byMonth} />
      </Card>

      {/* Distribución */}
      <div className="flex" style={{ gap: 16, marginBottom: 18, alignItems: "stretch" }}>
        <Card style={{ flex: 1 }}>
          <h3 className="font-head" style={{ fontSize: 16, fontWeight: 600, marginBottom: 2 }}>Clientes por variante</h3>
          {/* Encabezados de la misma altura en las dos tarjetas, para comparar fila contra fila. */}
          <p className="font-body" style={{ fontSize: 12, color: "var(--gris-texto)", marginBottom: 16 }}>
            Suscripciones activas hoy
          </p>
          <VariantBarList
            rows={clientsByVariant.map((p) => ({ label: p.variant, value: p.count, display: String(p.count) }))}
            fill="var(--lavanda-dark)"
            emptyMessage="Sin suscripciones activas"
          />
        </Card>
        <Card style={{ flex: 1 }}>
          <h3 className="font-head" style={{ fontSize: 16, fontWeight: 600, marginBottom: 2 }}>
            Ingresos por variante {revenueByVariant.length > 0 && <>· {formatMXN(revenueTotal)}</>}
          </h3>
          {/* La ventana va dicha: una tarjeta es de hoy y ésta el acumulado. */}
          <p className="font-body" style={{ fontSize: 12, color: "var(--gris-texto)", marginBottom: 16 }}>
            Histórico completo
          </p>
          <VariantBarList
            rows={revenueByVariant.map((r) => ({ label: r.variant, value: r.total, display: formatMXN(r.total) }))}
            fill="var(--rosa-bar)"
            emptyMessage="Aún no hay pagos registrados"
          />
        </Card>
      </div>

      {/* Pagos recientes */}
      <Card style={{ padding: 0, overflow: "hidden" }}>
        <div className="flex items-center justify-between" style={{ padding: "18px 22px 12px" }}>
          <h3 className="font-head" style={{ fontSize: 16, fontWeight: 600 }}>Pagos recientes</h3>
          <Link href="/admin/payments" className="font-body" style={{ color: "var(--lavanda)", fontSize: 13, fontWeight: 600, textDecoration: "none" }}>Ver todos →</Link>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "var(--gris-claro)" }}>
              {["Fecha", "Cliente", "Programa", "Monto", "Estado"].map((h) => (
                <th key={h} className="font-body" style={{ textAlign: h === "Monto" ? "right" : "left", padding: "10px 22px", fontWeight: 600, fontSize: 12, color: "var(--gris-texto)" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recent.length === 0 && (
              <tr><td colSpan={5} className="font-body" style={{ padding: "20px 22px", fontSize: 13, color: "var(--gris-texto)" }}>Aún no hay pagos registrados</td></tr>
            )}
            {recent.map((p, i) => {
              const s = paymentStatusBadge(p.status);
              return (
                <tr key={i} style={{ borderTop: "1px solid var(--gris-linea)" }}>
                  <td className="font-body" style={{ padding: "13px 22px", fontSize: 13.5, color: "var(--gris-texto)" }}>
                    {dayLabel(storedDay(p.invoice_date))}
                  </td>
                  <td className="font-body" style={{ padding: "13px 22px", fontSize: 13.5, fontWeight: 600 }}>{p.client_name}</td>
                  <td className="font-body" style={{ padding: "13px 22px", fontSize: 13.5, color: "var(--gris-texto)" }}>{p.program_name}</td>
                  <td className="font-body" style={{ padding: "13px 22px", fontSize: 13.5, fontWeight: 600, textAlign: "right" }}>{formatMXN(p.amount_paid)}</td>
                  <td style={{ padding: "13px 22px" }}>
                    <span className="font-body" style={{ fontSize: 11.5, fontWeight: 600, padding: "3px 9px", borderRadius: 999, background: s.bg, color: s.color }}>{s.text}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {/* Cancelaciones: el mismo esqueleto que el par de variantes. Los subtítulos dicen qué mide cada % (una tasa frente a una parte del total), para no compararlos. */}
      <div className="flex" style={{ gap: 16, marginTop: 18, alignItems: "stretch" }}>
        <Card style={{ flex: 1 }}>
          <h3 className="font-head" style={{ fontSize: 16, fontWeight: 600, marginBottom: 2 }}>Cancelaciones por variante</h3>
          <p className="font-body" style={{ fontSize: 12, color: "var(--gris-texto)", marginBottom: 16 }}>
            Histórico completo · % de quienes se suscribieron
          </p>
          {/* La barra escala el conteo, no la tasa: 3 de 40 y 3 de 4 son problemas distintos. */}
          <VariantBarList
            rows={churnByVariant.map((c) => ({
              label: c.variant,
              value: c.churned,
              display: countWithShare(c.churned, c.rate),
            }))}
            fill="var(--ambar)"
            emptyMessage="Nadie ha cancelado todavía"
          />
        </Card>
        <Card style={{ flex: 1 }}>
          <h3 className="font-head" style={{ fontSize: 16, fontWeight: 600, marginBottom: 2 }}>Razones de cancelación</h3>
          <p className="font-body" style={{ fontSize: 12, color: "var(--gris-texto)", marginBottom: 16 }}>
            Histórico completo · % del total de cancelaciones
          </p>
          <VariantBarList
            rows={cancellationReasons.map((r) => ({
              label: r.label,
              value: r.count,
              display: countWithShare(r.count, r.share),
            }))}
            fill="var(--ciruela-bar)"
            emptyMessage="Aún no hay motivos registrados"
          />
        </Card>
      </div>
    </div>
  );
}
