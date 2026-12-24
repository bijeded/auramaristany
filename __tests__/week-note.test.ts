import { describe, it, expect } from "vitest";
import { weekNote } from "@/lib/content/week-note";

type Subscription = Parameters<typeof weekNote>[1];

const RENEWAL = "Tu próxima semana se activa con tu renovación.";

const renewing: Subscription = {
  status: "active",
  cancel_at_period_end: false,
  completed_at: null,
  current_period_end: "2026-12-28T18:00:00Z",
};
const cancelled: Subscription = { ...renewing, cancel_at_period_end: true };
// Terminar el programa también deja puesta la cancelación programada.
const finishing: Subscription = {
  ...cancelled,
  completed_at: "2026-12-04T18:00:00Z",
  current_period_end: "2027-01-04T18:00:00Z",
};

describe("weekNote", () => {
  it.each([
    ["se renueva", renewing],
    ["canceló", cancelled],
    ["termina su programa", finishing],
  ])("con los 8 días no dice nada: %s", (_, subscription) => {
    expect(weekNote(8, subscription)).toBeNull();
  });

  it.each(["active", "trialing", "past_due"] as const)("%s: avisa de la renovación, con 7 días y con 1", (status) => {
    expect(weekNote(7, { ...renewing, status })).toBe(RENEWAL);
    expect(weekNote(1, { ...renewing, status })).toBe(RENEWAL);
  });

  it("canceló: dice cuándo termina su acceso y no habla de renovar", () => {
    expect(weekNote(4, cancelled)).toBe("Tu acceso termina el 28 de diciembre de 2026.");
  });

  it("termina su programa: habla de su último mes, no de una baja", () => {
    expect(weekNote(5, finishing)).toBe("Tu último mes termina el 4 de enero de 2027.");
  });

  it("un final a las 19:00 en México conserva su día, aunque en UTC ya sea el siguiente", () => {
    expect(weekNote(4, { ...cancelled, current_period_end: "2026-12-29T01:00:00Z" })).toBe(
      "Tu acceso termina el 28 de diciembre de 2026."
    );
  });
});
