import { describe, it, expect } from "vitest";
import {
  getCurrentDayKey,
  toDayOfWeek,
} from "@/lib/content/access";
import { addDays, mexicoDay, storedDay } from "@/lib/calendar-day";

const PERIOD_START = "2026-06-02T15:00:00Z"; // martes, 09:00 en México

/** El día `days` días después del inicio del periodo. */
const daysAfter = (startIso: string, days: number) => addDays(mexicoDay(startIso), days);

describe("toDayOfWeek", () => {
  it("maps Sunday (0) to domingo", () => {
    expect(toDayOfWeek(storedDay("2026-06-07"))).toBe("domingo");
  });

  it("maps Monday (1) to lunes", () => {
    expect(toDayOfWeek(storedDay("2026-06-08"))).toBe("lunes");
  });
});

describe("getCurrentDayKey", () => {
  it("returns week 1 on the period start day", () => {
    const today = daysAfter(PERIOD_START, 0); // day 0 → week 1
    const key = getCurrentDayKey(PERIOD_START, today);
    expect(key.week_number).toBe(1);
  });

  it("returns week 1 on day 6", () => {
    const today = daysAfter(PERIOD_START, 6);
    const key = getCurrentDayKey(PERIOD_START, today);
    expect(key.week_number).toBe(1);
  });

  it("returns week 2 on day 7", () => {
    const today = daysAfter(PERIOD_START, 7);
    const key = getCurrentDayKey(PERIOD_START, today);
    expect(key.week_number).toBe(2);
  });

  it("returns week 4 on day 21", () => {
    const today = daysAfter(PERIOD_START, 21);
    const key = getCurrentDayKey(PERIOD_START, today);
    expect(key.week_number).toBe(4);
  });

  it("clamps to week 4 on day 28 (5th week territory)", () => {
    const today = daysAfter(PERIOD_START, 28);
    const key = getCurrentDayKey(PERIOD_START, today);
    expect(key.week_number).toBe(4);
  });

  it("clamps to week 4 on day 35", () => {
    const today = daysAfter(PERIOD_START, 35);
    const key = getCurrentDayKey(PERIOD_START, today);
    expect(key.week_number).toBe(4);
  });

  it("returns the correct day_of_week for today", () => {
    // PERIOD_START is Tuesday 2026-06-02; day +2 = 2026-06-04 = Thursday
    const today = daysAfter(PERIOD_START, 2);
    const key = getCurrentDayKey(PERIOD_START, today);
    expect(key.day_of_week).toBe("jueves");
  });

  it("never returns week_number < 1 when today is before period start", () => {
    const yesterday = daysAfter(PERIOD_START, -1);
    const key = getCurrentDayKey(PERIOD_START, yesterday);
    expect(key.week_number).toBeGreaterThanOrEqual(1);
  });

  // Se suscribió el lunes 5 de enero a las 19:00 en México, que en UTC ya era
  // martes. Mover sólo "hoy" y no el inicio del periodo retrasaría sus semanas.
  describe("cliente que se suscribió después de las 18:00", () => {
    const EVENING_START = "2026-01-06T01:00:00Z";

    it.each([
      ["lunes 5, 19:30", "2026-01-06T01:30:00Z", 1],
      ["lunes 12, 10:00", "2026-01-12T16:00:00Z", 2],
      ["lunes 12, 19:30", "2026-01-13T01:30:00Z", 2],
    ])("%s", (_label, instant, week) => {
      expect(getCurrentDayKey(EVENING_START, mexicoDay(instant))).toEqual({
        week_number: week,
        day_of_week: "lunes",
      });
    });
  });
});
