"use client";

import dynamic from "next/dynamic";
import { loadFailed } from "@/components/ui/load-failed";
import type { PerfPoint } from "@/lib/content/history-helpers";
import { kgToLb } from "@/lib/content/weight-units";
import type { WeightUnit } from "@/hooks/useProgressForm";

// La librería de gráficas se descarga aparte; mientras, un hueco de la misma altura.
const PerformanceLineChart = dynamic(
  () =>
    import("./PerformanceLineChart")
      .then((m) => m.PerformanceLineChart)
      .catch(() => loadFailed("No se pudo cargar la gráfica. Recarga la página.")),
  { ssr: false, loading: () => <div style={{ height: 200 }} /> }
);

const METRIC_LABELS: Record<string, { label: string; unit: string }> = {
  reps_done: { label: "Reps", unit: "" },
  weight_kg: { label: "Peso", unit: " kg" },
};

function shortDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
}

export function PerformanceChart({
  points,
  metric,
  weightUnit = "kg",
}: {
  points: PerfPoint[];
  metric: string;
  weightUnit?: WeightUnit;
}) {
  const inLb = metric === "weight_kg" && weightUnit === "lb";
  const unit = inLb ? " lb" : METRIC_LABELS[metric]?.unit ?? "";
  const data = points
    .filter((p) => p.values[metric] != null)
    .map((p) => {
      const raw = p.values[metric] as number;
      return { date: shortDate(p.date), value: inLb ? kgToLb(raw) : raw };
    });

  if (data.length < 2) {
    return (
      <div className="font-body" style={{ textAlign: "center", padding: "40px 10px", fontSize: 13, color: "var(--gris-texto)" }}>
        Registra al menos 2 entrenamientos para ver tu progreso
      </div>
    );
  }

  return (
    <PerformanceLineChart data={data} unit={unit} label={METRIC_LABELS[metric]?.label ?? metric} />
  );
}
