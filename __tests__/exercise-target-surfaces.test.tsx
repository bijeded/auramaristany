import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { ExerciseListBlock } from "@/components/portal/blocks/ExerciseListBlock";
import { ExerciseListReadOnly } from "@/components/portal/blocks/ExerciseListReadOnly";
import { ExerciseListLogged } from "@/components/portal/blocks/ExerciseListLogged";

afterEach(cleanup);

// "45" en reps: lo que quedó de antes de que el ejercicio fuera por tiempo.
const exercise = (metrics: string[]) => ({
  id: "e1", name: "Sentadilla", sets: 3, reps: "45", work_seconds: 45, rest_seconds: 30, metrics,
});

const today = (metrics: string[]) =>
  render(
    <ExerciseListBlock
      content={{ exercises: [exercise(metrics)] }}
      formState={{ e1: { completed: false, series: Array.from({ length: 3 }, () => ({ reps_done: "", weight_kg: "" })) } }}
      weightUnits={{}}
      onUpdateCompleted={vi.fn()}
      onUpdateSeries={vi.fn()}
      onSetWeightUnit={vi.fn()}
    />
  );

describe("un ejercicio por tiempo", () => {
  it("hoy: series, actividad y descanso van por separado", () => {
    today(["reps_done"]);

    expect(screen.getByText("3 series")).toBeTruthy();
    expect(screen.getByText("Actividad 45 seg")).toBeTruthy();
    expect(screen.getByText("Descanso 30 seg")).toBeTruthy();
    expect(screen.queryByText(/repeticiones/)).toBeNull();
  });

  it.each([
    [["reps_done"], 3, false],
    [["weight_kg"], 3, true],
    [["reps_done", "weight_kg"], 6, true],
  ])("hoy: con %j se registran sólo esos campos, sin sugerir 45 reps", (metrics, inputs, weight) => {
    today(metrics);

    expect(screen.getByText(/Mi registro · 3 series de 45 seg$/)).toBeTruthy();
    expect(screen.getAllByRole("textbox")).toHaveLength(inputs);
    expect(screen.queryByPlaceholderText("45")).toBeNull();
    expect(screen.queryByText(/^Peso/) !== null).toBe(weight);
  });

  it("hoy: sin nada que registrar, no hay cuadro de registro", () => {
    today([]);

    expect(screen.queryByText(/Mi registro/)).toBeNull();
    expect(screen.getByRole("button", { name: /Marcar Sentadilla/ })).toBeTruthy();
  });

  it.each([
    ["sin registro", <ExerciseListReadOnly key="r" content={{ exercises: [exercise([])] }} />],
    ["ya registrado", <ExerciseListLogged key="l" content={{ exercises: [exercise(["reps_done"])] }} loggedExercises={null} />],
  ])("día %s: mismo orden y mismas palabras", (_label, view) => {
    const { container } = render(view);

    expect(container.textContent).toContain("3 series · Actividad 45 seg · Descanso 30 seg");
    expect(container.textContent).not.toContain("repeticiones");
  });
});
