import { describe, it, expect, vi, afterEach } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/portal/today",
}));

import { CardioZoneBlock } from "@/components/portal/blocks/CardioZoneBlock";
import { BlockView } from "@/components/portal/blocks/BlockView";
import { WorkoutView } from "@/components/portal/WorkoutView";
import { BlockListEditor, type EditorBlock } from "@/components/admin/BlockListEditor";
import type { TodayContent } from "@/lib/content/queries";

afterEach(cleanup);

const age = (zone: number) =>
  screen.getByRole("spinbutton", { name: `Tu edad (años) Calculadora Cardio Zona ${zone}` }) as HTMLInputElement;
const type = (zone: number, value: string) => fireEvent.change(age(zone), { target: { value } });

describe("CardioZoneBlock", () => {
  it.each([
    [2, "102 – 119"],
    [3, "119 – 136"],
  ] as const)("Zona %i: muestra su rango a los 50 años", (zone, range) => {
    render(<CardioZoneBlock zone={zone} />);
    type(zone, "50");

    expect(screen.getByText(`Calculadora Cardio Zona ${zone}`)).toBeTruthy();
    expect(screen.getByText(range)).toBeTruthy();
    expect(screen.getByText("pulsaciones por minuto")).toBeTruthy();
  });

  it("sin edad no muestra ni rango ni error", () => {
    render(<CardioZoneBlock zone={3} />);

    expect(screen.queryByText("pulsaciones por minuto")).toBeNull();
    expect(screen.queryByText("Ingresa una edad adecuada.")).toBeNull();
  });

  it.each(["12", "111"])("a los %s años pide una edad adecuada y no da rango", (value) => {
    render(<CardioZoneBlock zone={3} />);
    type(3, value);

    expect(screen.getByText("Ingresa una edad adecuada.")).toBeTruthy();
    expect(screen.queryByText("pulsaciones por minuto")).toBeNull();
  });

  it("dos calculadoras en la misma página no comparten la edad", () => {
    render(<><CardioZoneBlock zone={2} /><CardioZoneBlock zone={3} /></>);
    type(2, "50");

    expect(age(2).value).toBe("50");
    expect(age(3).value).toBe("");
    expect(screen.getAllByText("pulsaciones por minuto")).toHaveLength(1);
  });

  it("el campo de edad mide al menos 44px", () => {
    render(<CardioZoneBlock zone={3} />);
    expect(age(3).style.minHeight).toBe("44px");
  });
});

describe("dónde se muestra el bloque cardio_zone3", () => {
  it("en un pilar o un día pasado (BlockView)", () => {
    render(<BlockView block={{ id: "b", block_type: "cardio_zone3", content: {} }} />);
    expect(age(3)).toBeTruthy();
  });

  it("en la actividad de hoy (WorkoutView), junto a la Zona 2", () => {
    const content: TodayContent = {
      day: {
        id: "d", week_number: 1, day_of_week: "miercoles", workout_focus: null, title: "Cardio",
        description: null, day_type: "workout", duration_minutes: null,
      },
      blocks: [
        { id: "z2", block_type: "cardio_zone2", sort_order: 0, content: {} },
        { id: "z3", block_type: "cardio_zone3", sort_order: 1, content: {} },
      ],
      currentDayKey: { week_number: 1, day_of_week: "miercoles" },
      progress: { text: "Mes 2 de 6" } as TodayContent["progress"],
      repeatLabel: null,
      programSlug: "cuarenta-mas",
      subscriptionId: "sub",
      existingLog: null,
      effectiveDate: "2026-12-16",
    };
    render(<WorkoutView content={content} dateLabel="Hoy" />);

    expect(age(2)).toBeTruthy();
    expect(age(3)).toBeTruthy();
  });
});

describe("BlockListEditor", () => {
  it("permite agregar la calculadora de la Zona 3 y dice qué verá el cliente", () => {
    let saved: EditorBlock[] = [];
    function Editor() {
      const [blocks, setBlocks] = useState<EditorBlock[]>([]);
      saved = blocks;
      return <BlockListEditor blocks={blocks} setBlocks={setBlocks} />;
    }
    const { container } = render(<Editor />);
    fireEvent.click(screen.getByRole("button", { name: "Calculadora Cardio Zona 3" }));

    expect(saved.map((b) => [b.block_type, b.content])).toEqual([["cardio_zone3", {}]]);
    expect(within(container).getByText(/El cliente verá la calculadora de Cardio Zona 3/)).toBeTruthy();
  });
});
