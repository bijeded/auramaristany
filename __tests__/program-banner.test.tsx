import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { ProgramBanner } from "@/components/portal/ProgramBanner";
import { contentProgressLabel } from "@/lib/portal/progress-display";

afterEach(cleanup);

const progress = (billingModel: string, durationMonths: number | null, month: number) =>
  contentProgressLabel({ billingModel, durationMonths, monthsElapsed: month, rungName: "Avanzado", contentOrdinal: month, contentLoops: 0 });

function barWidth(month: Parameters<typeof ProgramBanner>[0]["month"]) {
  const { container } = render(<ProgramBanner month={month} />);
  return (container.querySelector('[style*="width"]') as HTMLElement).style.width;
}

describe("ProgramBanner", () => {
  // Paulina: "Mes 2 de 6 · Semana 4" salía con la barra llena, porque medía la semana.
  it.each([
    [2, 4, "33%"],
    [2, 1, "33%"],
    [1, 4, "17%"],
    [6, 1, "100%"],
  ])("en el Mes %i de 6, Semana %i, la barra mide el programa: %s", (month, week, width) => {
    expect(
      barWidth({
        progress: progress("fixed_term_monthly", 6, month),
        repeatLabel: null,
        currentDayKey: { week_number: week, day_of_week: "miercoles" },
        programSlug: "cuarenta-mas",
      })
    ).toBe(width);
    expect(screen.getByText(`· Semana ${week}`)).toBeTruthy();
  });

  it("sin un final contra el cual medir, la barra sigue las semanas del mes", () => {
    expect(
      barWidth({
        progress: progress("rolling_monthly", null, 2),
        repeatLabel: null,
        currentDayKey: { week_number: 3, day_of_week: "miercoles" },
        programSlug: "strong-fit",
      })
    ).toBe("75%");
  });
});
