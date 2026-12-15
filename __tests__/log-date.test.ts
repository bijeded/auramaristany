import { describe, it, expect } from "vitest";
import { isAcceptedLogDate, todayFormKey } from "@/lib/content/log-date";
import { storedDay } from "@/lib/calendar-day";

describe("isAcceptedLogDate", () => {
  it.each([
    ["hoy", "2026-12-15", "2026-12-15"],
    ["el día anterior", "2026-12-14", "2026-12-15"],
    ["el día anterior, cruzando el mes", "2026-11-30", "2026-12-01"],
    ["el día anterior, cruzando el año", "2026-12-31", "2027-01-01"],
    ["el 29 de febrero, desde el 1 de marzo", "2028-02-29", "2028-03-01"],
  ])("acepta %s", (_label, logDate, today) => {
    expect(isAcceptedLogDate(logDate, storedDay(today))).toBe(true);
  });

  it.each([
    ["dos días antes", "2026-12-13", "2026-12-15"],
    ["mañana", "2026-12-16", "2026-12-15"],
    ["una fecha imposible", "2026-13-45", "2026-12-15"],
    ["un texto vacío", "", "2026-12-15"],
    ["el 28 de febrero de un bisiesto, desde el 1 de marzo", "2028-02-28", "2028-03-01"],
  ])("rechaza %s", (_label, logDate, today) => {
    expect(isAcceptedLogDate(logDate, storedDay(today))).toBe(false);
  });
});

describe("todayFormKey", () => {
  it("cambia con el día de programa y con la fecha", () => {
    const base = { day: { id: "d1" }, effectiveDate: "2026-12-22" };
    const key = todayFormKey(base);

    expect(todayFormKey({ ...base })).toBe(key);
    expect(todayFormKey({ ...base, day: { id: "d2" } })).not.toBe(key);
    // Días 29–31: mismo día de programa, otra fecha.
    expect(todayFormKey({ ...base, effectiveDate: "2026-12-29" })).not.toBe(key);
  });

  it("tiene un valor propio cuando no hay contenido", () => {
    expect(todayFormKey(null)).toBe("sin-contenido");
  });
});
