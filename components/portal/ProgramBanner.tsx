import type { ContentMonth } from "@/lib/content/queries";

const PROGRAM_NAMES: Record<string, string> = {
  "cuarenta-mas": "CuarentaMás",
  "cuarenta-mas-extra": "CuarentaMás Extra",
  "strong-fit": "Strong & Fit",
};

/** Dónde va en su programa. No depende de que hoy haya actividad. */
export function ProgramBanner({
  month: { progress, repeatLabel, currentDayKey, programSlug },
}: {
  month: Pick<ContentMonth, "progress" | "repeatLabel" | "currentDayKey" | "programSlug">;
}) {
  const weekNumber = currentDayKey.week_number;
  const programName = PROGRAM_NAMES[programSlug] ?? programSlug;
  // El mismo avance que enseña Perfil. Sin un final contra el cual medir (Extra,
  // Strong & Fit), la barra sigue las semanas del mes.
  const barPercent = progress.percent ?? (weekNumber / 4) * 100;

  return (
    <div
      className="rounded-xl p-4 mb-5"
      style={{ background: "rgb(242,242,242)" }}
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <p
            className="font-body"
            style={{
              fontSize: 10.5,
              fontWeight: 600,
              color: "#a87b73",
              letterSpacing: "0.6px",
              textTransform: "uppercase",
            }}
          >
            Tu progreso
          </p>
          <p
            className="font-head mt-0.5"
            style={{ fontSize: 22, fontWeight: 600, color: "#5e3d38" }}
          >
            {progress.text}{" "}
            <span style={{ fontSize: 15, color: "#a87b73", fontWeight: 400 }}>
              · Semana {weekNumber}
            </span>
          </p>
          {/* Persistente mientras dure la vuelta, no un aviso que se cierra:
              reconocer el contenido sin explicación se lee como un error. */}
          {repeatLabel && (
            <p
              className="font-body mt-1"
              style={{ fontSize: 12, color: "#a87b73" }}
            >
              {repeatLabel}
            </p>
          )}
        </div>
        <span
          className="font-body rounded-full px-3 py-1.5 text-center"
          style={{
            fontSize: 11.5,
            background: "rgba(255,255,255,0.7)",
            color: "#7a5048",
          }}
        >
          {programName}
        </span>
      </div>
      <div
        className="rounded-full overflow-hidden"
        style={{ height: 6, background: "rgba(168,123,115,0.3)" }}
      >
        <div
          className="h-full rounded-full transition-all"
          style={{
            width: `${barPercent}%`,
            background: "var(--lavanda)",
          }}
        />
      </div>
    </div>
  );
}
