"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

/** El dibujo de `PerformanceChart`, en su propio archivo para que Recharts no vaya en la primera carga. */
export function PerformanceLineChart({
  data,
  unit,
  label,
}: {
  data: { date: string; value: number }[];
  unit: string;
  label: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid stroke="#f0eae9" vertical={false} />
        <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--gris-suave)" }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fontSize: 10, fill: "var(--gris-suave)" }} tickLine={false} axisLine={false} width={36} />
        <Tooltip
          formatter={(v: unknown) => [`${v}${unit}`, label]}
          contentStyle={{ borderRadius: 8, fontSize: 12, fontFamily: "var(--font-body)" }}
        />
        <Line type="monotone" dataKey="value" stroke="var(--lavanda-dark)" strokeWidth={2.5} dot={{ r: 4, fill: "#fff", stroke: "var(--lavanda-dark)", strokeWidth: 2.5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}
