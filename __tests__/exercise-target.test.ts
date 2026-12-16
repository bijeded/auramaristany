import { describe, it, expect } from "vitest";
import { newExercise, targetKind, withTargetKind, TARGET_KINDS } from "@/lib/admin/exercise-target";

describe("exercise-target", () => {
  it("un ejercicio nuevo es por tiempo, con 45 segundos", () => {
    const ex = newExercise();

    expect(targetKind(ex)).toBe("time");
    expect(ex.work_seconds).toBe(45);
  });

  it("sin work_seconds (contenido de antes) es por repeticiones", () => {
    expect(targetKind({})).toBe("reps");
  });

  it.each([
    ["45", 45],
    [" 30 ", 30],
    ["10 a 12", 45],
    ["", 45],
    ["0", 45],
    ["9999", 45],
  ])("al pasar a tiempo, %j repeticiones quedan como %i segundos", (reps, seconds) => {
    const ex = withTargetKind({ ...newExercise(), reps, work_seconds: undefined }, "time");

    expect(ex.work_seconds).toBe(seconds);
    expect(ex.reps).toBe(reps);
  });

  it("al volver a repeticiones recupera las que tenía y no guarda segundos", () => {
    const before = withTargetKind({ ...newExercise(), reps: "10 a 12" }, "reps");
    const after = withTargetKind(withTargetKind(before, "time"), "reps");

    expect(after).toEqual(before);
    expect(JSON.parse(JSON.stringify(after))).not.toHaveProperty("work_seconds");
  });

  it("elegir lo que ya era no cambia los segundos", () => {
    const ex = { ...newExercise(), work_seconds: 20 };

    expect(withTargetKind(ex, "time").work_seconds).toBe(20);
  });

  it("ofrece exactamente las dos formas", () => {
    expect(TARGET_KINDS.map((k) => k.value)).toEqual(["time", "reps"]);
  });
});
