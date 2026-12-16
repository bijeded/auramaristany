import Link from "next/link";
import { ChevronRight, Dumbbell, Sparkles } from "lucide-react";
import { NO_ACTIVITIES_LABEL, type TodayButton } from "@/lib/content/today-screen";
import type { ContentMonth } from "@/lib/content/queries";
import { PortalHeader } from "./PortalHeader";
import { ProgramBanner } from "./ProgramBanner";

// `font-head` va escrito: la regla base sólo alcanza a <button>, no a un enlace
// con aspecto de botón (openspec/specs/button-typography).
function TodayLink({ button }: { button: TodayButton }) {
  const Icon = button.isActivity ? Dumbbell : Sparkles;
  return (
    <Link
      href={button.href}
      className="flex items-center gap-3 rounded-xl p-4 font-head font-medium"
      style={{
        minHeight: 80,
        fontSize: 18,
        lineHeight: 1.3,
        color: "var(--negro)",
        background: button.isActivity ? "var(--lavanda-soft)" : "var(--rosa-soft)",
      }}
    >
      <span
        className="flex flex-shrink-0 items-center justify-center rounded-full"
        style={{ width: 44, height: 44, background: "var(--blanco)" }}
      >
        <Icon size={20} color="var(--lavanda-dark)" />
      </span>
      {/* minWidth: 0 para que un título largo se parta en vez de ensanchar la fila. */}
      <span className="flex-1" style={{ minWidth: 0, overflowWrap: "anywhere" }}>
        {button.label}
      </span>
      <ChevronRight size={20} className="flex-shrink-0" color="var(--lavanda-dark)" />
    </Link>
  );
}

/** Hoy: el banner y un botón por cada cosa que hay; sin botones, "Sin actividades". */
export function TodayView({
  month,
  buttons,
  dateLabel,
}: {
  month: ContentMonth | null;
  buttons: TodayButton[];
  dateLabel: string;
}) {
  return (
    <div style={{ background: "var(--blanco)" }}>
      <PortalHeader dateLabel={dateLabel} />
      <div className="px-4 pt-4 pb-8">
        <h1 className="sr-only">Hoy</h1>
        {month && <ProgramBanner month={month} />}
        {buttons.length > 0 ? (
          <div className="flex flex-col gap-3">
            {buttons.map((button) => (
              <TodayLink key={button.href} button={button} />
            ))}
          </div>
        ) : (
          <p
            className="rounded-xl p-8 text-center font-head"
            style={{ fontSize: 18, background: "var(--rosa-soft)", color: "var(--gris-texto)" }}
          >
            {NO_ACTIVITIES_LABEL}
          </p>
        )}
      </div>
    </div>
  );
}
