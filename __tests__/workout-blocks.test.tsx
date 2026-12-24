import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), usePathname: () => "/portal/today" }));

import { WorkoutView } from "@/components/portal/WorkoutView";
import { BlockView } from "@/components/portal/blocks/BlockView";
import { BLOCK_TYPES, type BlockType } from "@/lib/content/block-types";
import type { TodayContent } from "@/lib/content/queries";

afterEach(cleanup);

const CONTENT: Record<BlockType, Record<string, unknown>> = {
  text: { html: "<p>Calentamiento</p>" },
  youtube: { video_id: "abc", title: "Movilidad" },
  pdf: { storage_path: "pdfs/guia.pdf", filename: "guia.pdf", label: "Guía" },
  image: { storage_path: "images/foto.jpg", alt: "Postura" },
  exercise_list: {
    exercises: [{ id: "e1", name: "Sentadilla", sets: 1, reps: "10", rest_seconds: 60, metrics: ["reps_done"] }],
  },
  cardio_zone2: {},
  cardio_zone3: {},
  agendar: {},
};

/** Sin los ids de `useId`, que cambian en cada render. */
const htmlOf = (el: HTMLElement) => el.innerHTML.replace(/_r_\w+_/g, "id");

const block = (block_type: BlockType) => ({ id: block_type, block_type, sort_order: 0, content: CONTENT[block_type] });
const today = (block_type: BlockType) => htmlOf(render(
  <WorkoutView
    dateLabel="Hoy"
    booking={{ hasFutureCall: false, nextCallDate: null }}
    content={{
      day: {
        id: "d", week_number: 1, day_of_week: "lunes", workout_focus: null, title: "Pierna",
        description: null, day_type: "workout", duration_minutes: null,
      },
      blocks: [block(block_type)],
      currentDayKey: { week_number: 1, day_of_week: "lunes" },
      progress: { text: "Mes 1 de 6" } as TodayContent["progress"],
      repeatLabel: null, programSlug: "strong-fit", subscriptionId: "sub", existingLog: null, effectiveDate: "2026-12-14",
    }}
  />
).container);
const elsewhere = (block_type: BlockType) => htmlOf(render(<BlockView block={block(block_type)} />).container);

describe("los bloques en el entrenamiento del día y fuera de él", () => {
  it.each(BLOCK_TYPES.filter((t) => t !== "exercise_list" && t !== "agendar"))("%s se ve igual en los dos", (type) => {
    const html = elsewhere(type);

    expect(html).not.toBe("");
    expect(today(type)).toContain(html);
  });

  it("los ejercicios se registran sólo en el del día", () => {
    expect(today("exercise_list")).toContain("Marcar como hecho");
    expect(elsewhere("exercise_list")).toContain("Sentadilla");
    expect(elsewhere("exercise_list")).not.toContain("Marcar como hecho");
  });

  it("la llamada se agenda sólo desde el del día", () => {
    expect(today("agendar")).toContain("/portal/booking");
    expect(elsewhere("agendar")).not.toContain("/portal/booking");
  });
});
