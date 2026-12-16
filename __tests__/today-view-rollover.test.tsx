import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  usePathname: () => "/portal/today",
}));

import { WorkoutView } from "@/components/portal/WorkoutView";
import { sentForms } from "@/hooks/sent-forms";
import { todayFormKey } from "@/lib/content/log-date";
import type { TodayContent } from "@/lib/content/queries";

const content = (day: string, date: string, exerciseId: string): TodayContent => ({
  day: {
    id: day, week_number: 4, day_of_week: day, workout_focus: null, title: `Entreno ${day}`,
    description: null, day_type: "workout", duration_minutes: null,
  },
  blocks: [{
    id: `block-${day}`, block_type: "exercise_list", sort_order: 0,
    content: { exercises: [{ id: exerciseId, name: exerciseId, sets: 1, reps: "10", rest_seconds: 60, metrics: ["reps_done"] }] },
  }],
  currentDayKey: { week_number: 4, day_of_week: "lunes" },
  progress: { text: "Mes 1 de 6" } as TodayContent["progress"],
  repeatLabel: null,
  programSlug: "strong-fit",
  subscriptionId: "sub",
  existingLog: null,
  effectiveDate: date,
});

const MONDAY = content("lunes", "2026-12-14", "sentadilla");
const TUESDAY = content("martes", "2026-12-15", "press");

// Igual que app/portal/today/page.tsx y today/actividad/page.tsx.
const view = (c: TodayContent) => <WorkoutView key={todayFormKey(c)} content={c} dateLabel="Hoy" />;

let bodies: Record<string, unknown>[];
let status: number;

beforeEach(() => {
  vi.useFakeTimers();
  sentForms.clear();
  refresh.mockClear();
  bodies = [];
  status = 200;
  global.fetch = vi.fn(async (_url: unknown, init: { body: string }) => {
    bodies.push(JSON.parse(init.body));
    return { ok: status === 200, status, json: async () => ({ id: "log", isCurrentDay: true }) };
  }) as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const notes = () => screen.getByPlaceholderText(/Cómo te sentiste/);
const autosave = () => act(async () => { await vi.advanceTimersByTimeAsync(1500); });

describe("WorkoutView — cambio de día", () => {
  it("lo escrito el lunes se guarda el lunes y nunca llega al martes", async () => {
    const { rerender } = render(view(MONDAY));
    fireEvent.change(notes(), { target: { value: "nota del lunes" } });

    rerender(view(TUESDAY));
    fireEvent.click(screen.getByRole("button", { name: "Marcar press como completado" }));
    await autosave();

    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toMatchObject({
      dayId: "lunes", logDate: "2026-12-14", generalNotes: "nota del lunes",
    });
    expect(bodies[1]).toMatchObject({ dayId: "martes", logDate: "2026-12-15", generalNotes: "" });
    expect(Object.keys(bodies[1].exercisesDone as object)).toEqual(["press"]);
  });

  it("un formulario vencido lo explica y ofrece el entrenamiento de hoy", async () => {
    status = 409;
    render(view(MONDAY));
    fireEvent.change(notes(), { target: { value: "nota tardía" } });
    await autosave();

    expect(screen.getByRole("status")).toHaveTextContent(
      "Este entrenamiento es de otro día y tu cambio no se guardó."
    );
    expect(screen.queryByText(/conexión/i)).toBeNull();
    expect(notes()).toHaveValue("nota tardía");

    fireEvent.click(screen.getByRole("button", { name: "Ver el de hoy" }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe("WorkoutView — dónde se enseña", () => {
  it("en Hoy lleva el banner de progreso y ningún enlace de vuelta", () => {
    render(view(MONDAY));
    expect(screen.getByText("Tu progreso")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Volver a Hoy" })).toBeNull();
  });

  it("en la página de la actividad lleva el enlace a Hoy y no el banner", () => {
    render(<WorkoutView content={MONDAY} dateLabel="Hoy" backToToday />);
    expect(screen.getByRole("link", { name: "Volver a Hoy" })).toHaveAttribute("href", "/portal/today");
    expect(screen.queryByText("Tu progreso")).toBeNull();
  });
});
