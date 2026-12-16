import { describe, it, expect } from "vitest";
import { validateDayInput, validateBlock, validatePillarInput } from "@/lib/admin/content-validation";

describe("validatePillarInput", () => {
  it("acepta title válido", () => {
    expect(validatePillarInput({ title: "Nutrición" }).ok).toBe(true);
  });
  it("rechaza title vacío", () => {
    expect(validatePillarInput({ title: "  " }).ok).toBe(false);
  });
  it("rechaza title >200", () => {
    expect(validatePillarInput({ title: "x".repeat(201) }).ok).toBe(false);
  });
});

describe("validateDayInput", () => {
  const base = { title: "Día 1", weekNumber: 1, dayType: "workout", durationMinutes: 30, workoutFocus: "Fuerza" };
  it("acepta input válido", () => {
    expect(validateDayInput(base).ok).toBe(true);
  });
  it("rechaza title vacío", () => {
    expect(validateDayInput({ ...base, title: "  " }).ok).toBe(false);
  });
  it("rechaza title >200", () => {
    expect(validateDayInput({ ...base, title: "x".repeat(201) }).ok).toBe(false);
  });
  it("rechaza weekNumber fuera de 1–4", () => {
    expect(validateDayInput({ ...base, weekNumber: 5 }).ok).toBe(false);
    expect(validateDayInput({ ...base, weekNumber: 0 }).ok).toBe(false);
  });
  it("rechaza dayType fuera del enum", () => {
    expect(validateDayInput({ ...base, dayType: "yoga" }).ok).toBe(false);
  });
  it("rechaza durationMinutes fuera de 0–600", () => {
    expect(validateDayInput({ ...base, durationMinutes: 601 }).ok).toBe(false);
  });
  it("acepta durationMinutes null y workoutFocus null", () => {
    expect(validateDayInput({ ...base, durationMinutes: null, workoutFocus: null }).ok).toBe(true);
  });
});

describe("validateBlock", () => {
  it("acepta block_type permitido", () => {
    expect(validateBlock({ block_type: "text", content: { html: "<p>hola</p>" } }).ok).toBe(true);
  });
  it("rechaza block_type desconocido", () => {
    expect(validateBlock({ block_type: "iframe", content: {} }).ok).toBe(false);
  });
  it("acepta el bloque agendar (sin contenido a configurar)", () => {
    expect(validateBlock({ block_type: "agendar", content: {} }).ok).toBe(true);
  });
  it("acepta las calculadoras de cardio de las dos zonas", () => {
    expect(validateBlock({ block_type: "cardio_zone2", content: {} }).ok).toBe(true);
    expect(validateBlock({ block_type: "cardio_zone3", content: {} }).ok).toBe(true);
  });
  it("rechaza html de texto >50000", () => {
    expect(validateBlock({ block_type: "text", content: { html: "x".repeat(50001) } }).ok).toBe(false);
  });
});

describe("validateBlock — segundos de actividad", () => {
  const list = (...exercises: Record<string, unknown>[]) =>
    validateBlock({ block_type: "exercise_list", content: { exercises } });

  it("acepta segundos enteros de 1 a 3600, y los ejercicios por repeticiones", () => {
    expect(list({ name: "A", work_seconds: 1 }, { name: "B", work_seconds: 3600 }, { name: "C", reps: "12" })).toEqual({ ok: true });
    expect(validateBlock({ block_type: "exercise_list", content: {} }).ok).toBe(true);
  });

  it.each([[0], [-5], [45.5], [3601], ["45"], [NaN]])("rechaza %j y nombra el ejercicio", (work_seconds) => {
    const r = list({ name: "Press", work_seconds: 45 }, { name: " Sentadilla ", work_seconds });

    expect(r).toEqual({ ok: false, error: "Escribe los segundos de actividad de «Sentadilla» (de 1 a 3600)." });
  });

  it("sin nombre, lo ubica por su posición", () => {
    const r = list({ name: "Press", work_seconds: 45 }, { name: "", work_seconds: 0 });

    expect(r).toEqual({ ok: false, error: "Escribe los segundos de actividad del ejercicio 2 (de 1 a 3600)." });
  });
});
