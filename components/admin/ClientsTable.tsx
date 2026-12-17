"use client";

import { useState, useMemo } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Search, Trash2, Download } from "lucide-react";
import {
  filterClients, clientsToCSV, canDeleteClient,
  nextChargeCell, statusBadge, STATUS_FILTERS, parseStatusFilter, parseProgramFilter, buildClientFilterQuery,
  isInactive, INACTIVITY_THRESHOLD_DAYS,
  type ClientListRow, type StatusFilter,
} from "@/lib/admin/clients-helpers";
import { paginate } from "@/lib/admin/pagination";
import { dayLabel, relativeDayLabel } from "@/lib/admin/date-helpers";
import { storedDay } from "@/lib/calendar-day";
import { BADGE_TONE } from "@/lib/ui/badge-tones";

export function ClientsTable({
  rows,
  now,
}: {
  rows: ClientListRow[];
  now: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState("");

  const programs = useMemo(() => ["Todas", ...Array.from(new Set(rows.map((r) => r.program_name))).sort()], [rows]);
  // Los filtros se leen de la URL en cada render, sin copia en estado.
  const estado = parseStatusFilter(searchParams.get("status") ?? undefined);
  const prog = parseProgramFilter(searchParams.get("program"), programs);

  // La página pertenece a una combinación de filtros: si cambian, vuelve a la 1.
  const filterKey = `${estado ?? ""}|${prog}|${q}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (p: number) => setPageState({ key: filterKey, page: p });

  const activas = rows.filter((r) => r.status === "active").length;
  const filtered = filterClients(rows, { query: q, program: prog, status: estado, now });
  const { items, totalPages, page: current } = paginate(filtered, page);

  // replace y no push: un filtro no apila historial.
  function setFilters(next: { status: StatusFilter; program: string }) {
    const query = buildClientFilterQuery(next, searchParams.toString());
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function exportCSV() {
    const csv = clientsToCSV(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "clientes.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDelete(row: ClientListRow, e: React.MouseEvent) {
    e.stopPropagation();
    const guard = canDeleteClient([{ status: row.status }]);
    if (!guard.ok) return;
    if (!confirm(`¿Eliminar a ${row.full_name}? Se borrarán todos los datos, fotos y registros. Es irreversible.`)) return;
    const res = await fetch(`/api/admin/clients/${row.profile_id}`, { method: "DELETE" });
    if (res.ok) router.refresh();
    else {
      const j = await res.json().catch(() => ({}));
      alert(j.error ?? "No se pudo eliminar.");
    }
  }

  return (
    <div style={{ padding: "28px 32px 40px", maxWidth: 1200 }}>
      <div className="flex items-center justify-between" style={{ marginBottom: 20, gap: 16, flexWrap: "wrap" }}>
        <h1 className="font-head" style={{ fontSize: 28, fontWeight: 700 }}>
          Clientes <span style={{ fontSize: 17, color: "var(--gris-texto)", fontWeight: 400 }}>({activas} activas)</span>
        </h1>
        <div className="flex gap-2 items-center">
          <div style={{ position: "relative", width: 260 }}>
            <span style={{ position: "absolute", left: 12, top: 11 }}><Search size={17} color="var(--gris-suave)" /></span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o correo..."
              className="font-body" style={{ width: "100%", padding: "10px 12px 10px 36px", borderRadius: 10, border: "1px solid var(--gris-linea)", fontSize: 14 }} />
          </div>
          <button onClick={exportCSV} className="font-body flex items-center gap-2"
            style={{ background: "#fff", border: "1px solid var(--gris-linea)", borderRadius: 10, padding: "10px 14px", fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}>
            <Download size={16} /> Exportar CSV
          </button>
        </div>
      </div>

      {/* Programa en pills, estado en un select: once pills se partían en dos renglones. */}
      <div className="flex gap-2 flex-wrap items-center" style={{ marginBottom: 20 }}>
        {programs.map((f) => (
          <button key={f} className={"pill " + (prog === f ? "active" : "")} aria-pressed={prog === f} onClick={() => setFilters({ status: estado, program: f })}>{f}</button>
        ))}
        {/* Opciones de STATUS_FILTERS; la única escrita a mano es "sin filtro" (regla 8). */}
        <label className="font-body" style={{ marginLeft: 6, display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--gris-texto)" }}>
          <span>Estado</span>
          <select
            value={estado ?? ""}
            onChange={(e) => setFilters({ status: parseStatusFilter(e.target.value), program: prog })}
            className="font-body"
            style={{
              minHeight: 44, borderRadius: 999, border: "1px solid var(--gris-linea)",
              background: "#fff", color: "var(--gris-texto)", padding: "0 14px",
              fontSize: 13, fontWeight: 600, cursor: "pointer",
            }}
          >
            <option value="">Todos los estados</option>
            {STATUS_FILTERS.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: 48 }}>
          <p className="font-body" style={{ color: "var(--gris-texto)", fontSize: 14, marginBottom: 12 }}>No hay clientes con esos filtros.</p>
          <button onClick={() => { setQ(""); setFilters({ status: null, program: "Todas" }); }}
            className="font-body" style={{ background: "#fff", border: "1px solid var(--gris-linea)", borderRadius: 10, padding: "8px 14px", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
            Limpiar filtros
          </button>
        </div>
      ) : (
        <>
          <div style={{ background: "#fff", border: "1px solid var(--gris-linea)", borderRadius: 14, overflow: "hidden" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr style={{ background: "var(--gris-claro)" }}>
                {["Cliente", "Programa", "Inscripción", "Cobro / acceso", "Estado", "Último acceso", ""].map((h, i) => (
                  <th key={i} style={{ textAlign: "left", padding: "12px 20px", fontFamily: "var(--font-body)", fontWeight: 600, fontSize: 12, color: "var(--gris-texto)" }}>{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {items.map((c) => {
                  const badge = statusBadge(c.status);
                  const canDel = canDeleteClient([{ status: c.status }]).ok;
                  return (
                    <tr key={c.profile_id} style={{ borderTop: "1px solid var(--gris-linea)", cursor: "pointer" }}
                      onClick={() => router.push(`/admin/clients/${c.profile_id}`)}>
                      <td style={{ padding: "12px 20px" }}>
                        <div className="font-body" style={{ fontWeight: 600, fontSize: 14 }}>{c.full_name}</div>
                        <div className="font-body" style={{ color: "var(--gris-suave)", fontSize: 12 }}>{c.email}</div>
                      </td>
                      <td style={{ padding: "12px 20px" }}>
                        <span className="font-body" style={{ display: "inline-block", fontSize: 11.5, fontWeight: 600, padding: "3px 9px", borderRadius: 999, ...BADGE_TONE.lavender, whiteSpace: "nowrap" }}>{c.program_name}</span>
                        <div className="font-body" style={{ color: "var(--gris-suave)", fontSize: 12, marginTop: 4 }}>{c.variant_name}</div>
                      </td>
                      <td style={{ padding: "12px 20px", fontFamily: "var(--font-body)", fontSize: 13.5, color: "var(--gris-texto)" }}>{dayLabel(storedDay(c.enrollment_date))}</td>
                      <td style={{ padding: "12px 20px", fontFamily: "var(--font-body)", fontSize: 13.5, color: "var(--gris-texto)" }}>
                        {(() => {
                          const cell = nextChargeCell(c);
                          return (
                            <>
                              {cell.kind === "ending" && (
                                <div className="font-body" style={{ fontSize: 11.5, color: "var(--gris-texto)" }}>
                                  {cell.label}
                                </div>
                              )}
                              {cell.value}
                            </>
                          );
                        })()}
                      </td>
                      <td style={{ padding: "12px 20px" }}>
                        <span className="font-body" style={{ fontSize: 11.5, fontWeight: 600, padding: "3px 9px", borderRadius: 999, background: badge.bg, color: badge.color }}>{badge.label}</span>
                      </td>
                      {/* Último acceso. El umbral lo decide `isInactive`, como el filtro y el cron. */}
                      <td style={{ padding: "12px 20px", fontFamily: "var(--font-body)", fontSize: 13.5 }}>
                        {(() => {
                          const quiet = isInactive(c.last_activity_date, now, INACTIVITY_THRESHOLD_DAYS);
                          const color = quiet ? "var(--inactivo)" : "var(--gris-texto)";
                          // "Sin registros": nunca registró, distinto de un dato que falta.
                          if (c.last_activity_date === null) {
                            return <span style={{ color, fontWeight: 600 }}>Sin registros</span>;
                          }
                          return (
                            <>
                              <div style={{ color, fontWeight: quiet ? 600 : 400 }}>
                                {relativeDayLabel(c.last_activity_date, now)}
                              </div>
                              {/* --gris-texto: --gris-suave da 2.81:1 sobre blanco. */}
                              <div style={{ color: "var(--gris-texto)", fontSize: 12, marginTop: 2 }}>
                                {dayLabel(storedDay(c.last_activity_date))}
                              </div>
                            </>
                          );
                        })()}
                      </td>
                      <td style={{ padding: "12px 20px", textAlign: "right" }}>
                        <button onClick={(e) => handleDelete(c, e)} disabled={!canDel}
                          title={canDel ? "Eliminar" : "Tiene una suscripción activa"}
                          style={{ background: "none", border: "none", cursor: canDel ? "pointer" : "not-allowed", color: canDel ? "var(--error)" : "var(--gris-linea)" }}>
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between" style={{ marginTop: 16 }}>
            <span className="font-body" style={{ fontSize: 12.5, color: "var(--gris-texto)" }}>
              Mostrando {(current - 1) * 10 + 1}–{Math.min(current * 10, filtered.length)} de {filtered.length}
            </span>
            <div className="flex gap-2">
              <button disabled={current <= 1} onClick={() => setPage(current - 1)}
                className="font-body" style={{ background: "#fff", border: "1px solid var(--gris-linea)", borderRadius: 8, padding: "6px 12px", fontSize: 13, cursor: current <= 1 ? "not-allowed" : "pointer", opacity: current <= 1 ? 0.5 : 1 }}>Anterior</button>
              <button disabled={current >= totalPages} onClick={() => setPage(current + 1)}
                className="font-body" style={{ background: "#fff", border: "1px solid var(--gris-linea)", borderRadius: 8, padding: "6px 12px", fontSize: 13, cursor: current >= totalPages ? "not-allowed" : "pointer", opacity: current >= totalPages ? 0.5 : 1 }}>Siguiente</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
