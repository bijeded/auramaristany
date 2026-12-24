"use client";

import dynamic from "next/dynamic";
import { loadFailed } from "@/components/ui/load-failed";
import type { MonthRevenue } from "@/lib/admin/finance-helpers";

// La librería de gráficas se descarga aparte; mientras, un hueco de la misma altura.
const RevenueBars = dynamic(
  () =>
    import("./RevenueBars")
      .then((m) => m.RevenueBars)
      .catch(() => loadFailed("No se pudo cargar la gráfica. Recarga la página.")),
  { ssr: false, loading: () => <div style={{ height: 240 }} /> }
);

export function RevenueBarChart({ data }: { data: MonthRevenue[] }) {
  if (data.every((d) => d.total === 0)) {
    return (
      <div className="font-body" style={{ textAlign: "center", padding: "40px 10px", fontSize: 13, color: "var(--gris-texto)" }}>
        Aún no hay ingresos registrados
      </div>
    );
  }
  return <RevenueBars data={data} />;
}
