import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PortalHeader } from "./PortalHeader";
import { NO_ACTIVITIES_LABEL, TODAY_PATH } from "@/lib/content/today-screen";
import { shortWeekdayLabel } from "@/lib/admin/date-helpers";
import { storedDay } from "@/lib/calendar-day";
import type { WeekCalendarRow } from "@/lib/content/queries";

function RowContent({ row }: { row: WeekCalendarRow }) {
  return (
    <>
      <div style={{ minWidth: 86 }}>
        <span
          className="font-body"
          style={{
            fontSize: 12,
            fontWeight: row.isToday ? 700 : 500,
            color: row.isToday ? "var(--lavanda)" : "var(--gris-suave)",
          }}
        >
          {row.isToday ? "Hoy" : shortWeekdayLabel(storedDay(row.date))}
        </span>
      </div>
      <div className="flex-1 min-w-0">
        {row.title === null ? (
          <span
            className="font-body"
            style={{ fontSize: 14, color: "var(--gris-suave)" }}
          >
            {NO_ACTIVITIES_LABEL}
          </span>
        ) : (
          <>
            <span
              className="font-body block truncate"
              style={{
                fontSize: 14,
                fontWeight: row.isToday ? 600 : 400,
                color: "var(--gris-texto)",
              }}
            >
              {row.title}
            </span>
            {row.workout_focus && (
              <span
                className="font-body block truncate"
                style={{ fontSize: 12, color: "var(--gris-suave)" }}
              >
                {row.workout_focus}
              </span>
            )}
          </>
        )}
      </div>
      {row.isToday && (
        <ChevronRight size={18} style={{ color: "var(--lavanda)" }} />
      )}
    </>
  );
}

export function WeekView({
  rows,
  note,
  activityHref,
  dateLabel,
}: {
  rows: WeekCalendarRow[] | null;
  /** Por qué la lista trae menos días de los normales. */
  note: string | null;
  /** Dónde está el entrenamiento del día: depende de si el programa tiene pilares. */
  activityHref: string;
  dateLabel: string;
}) {
  return (
    <div style={{ background: "var(--blanco)" }}>
      <PortalHeader dateLabel={dateLabel} />

      <div className="px-4 pt-5 pb-8">
        <h1
          className="font-head font-semibold mb-1"
          style={{ fontSize: 22, color: "var(--gris-texto)" }}
        >
          Actividad Física de la Semana
        </h1>
        <p
          className="font-body mb-5"
          style={{ fontSize: 13, color: "var(--gris-suave)" }}
        >
          Recuerda revisar los otros pilares del mes para llevar a cabo el programa completo.
        </p>

        {!rows || rows.length === 0 ? (
          <div
            className="rounded-2xl p-6 text-center font-body"
            style={{
              background: "var(--rosa-soft)",
              color: "var(--gris-suave)",
              fontSize: 14,
            }}
          >
            Tu nueva serie se activa con tu próximo pago. ¡Nos vemos muy
            pronto!
          </div>
        ) : (
          <div
            className="rounded-2xl overflow-hidden"
            style={{ border: "1px solid var(--gris-linea)" }}
          >
            {rows.map((row, i) => {
              const rowStyle = {
                borderTop: i > 0 ? "1px solid var(--gris-linea)" : undefined,
                background: row.isToday ? "var(--rosa-soft)" : undefined,
                minHeight: 56,
              };
              return row.isToday ? (
                <Link
                  key={row.date}
                  href={row.title === null ? TODAY_PATH : activityHref}
                  className="flex items-center gap-3 px-4 py-3"
                  style={{ ...rowStyle, textDecoration: "none" }}
                >
                  <RowContent row={row} />
                </Link>
              ) : (
                <div
                  key={row.date}
                  className="flex items-center gap-3 px-4 py-3"
                  style={rowStyle}
                >
                  <RowContent row={row} />
                </div>
              );
            })}
          </div>
        )}

        {/* --gris-texto: --gris-suave sobre blanco no llega a 4.5:1. */}
        {note && rows && rows.length > 0 && (
          <p
            className="font-body text-center mt-4"
            style={{ fontSize: 14, color: "var(--gris-texto)" }}
          >
            {note}
          </p>
        )}
      </div>
    </div>
  );
}
