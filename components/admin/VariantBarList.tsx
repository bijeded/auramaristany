export interface VariantBarRow {
  label: string;
  /** Magnitud que define el ancho de la barra. */
  value: number;
  /** Ya formateado por quien llama: "2" o "$9,990". */
  display: string;
}

/**
 * Barras horizontales de las dos tarjetas de variante: un componente para ambas (regla 8), cada
 * una escalada contra su propio máximo porque miden unidades distintas.
 */
export function VariantBarList({
  rows,
  fill,
  emptyMessage,
}: {
  rows: VariantBarRow[];
  fill: string;
  emptyMessage: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="font-body" style={{ fontSize: 13, color: "var(--gris-texto)" }}>
        {emptyMessage}
      </p>
    );
  }

  const max = Math.max(1, ...rows.map((r) => r.value));

  return (
    <div className="flex flex-col" style={{ gap: 16 }}>
      {rows.map((r) => (
        <div key={r.label}>
          {/* `baseline`: la cifra se queda en su línea aunque el nombre se parta; `nowrap` no rompe "$9,990". */}
          <div
            className="flex"
            style={{ justifyContent: "space-between", alignItems: "baseline", gap: 12, marginBottom: 6 }}
          >
            <span className="font-body" style={{ fontSize: 13, fontWeight: 600 }}>{r.label}</span>
            <span className="font-body" style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap" }}>
              {r.display}
            </span>
          </div>
          <div style={{ height: 8, borderRadius: 4, background: "var(--gris-claro)" }}>
            <div style={{ height: 8, borderRadius: 4, width: `${(r.value / max) * 100}%`, background: fill }} />
          </div>
        </div>
      ))}
    </div>
  );
}
