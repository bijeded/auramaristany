import { describe, it, expect } from "vitest";
import { addDays, mexicoDay, storedDay } from "@/lib/calendar-day";

describe("mexicoDay", () => {
  // Junio de 2026: México es UTC-6, así que a las 18:00 ya es el día siguiente en UTC.
  it.each([
    ["17:59", "2026-06-04T23:59:00Z", "2026-06-04"],
    ["18:00, cuando cambia el día en UTC", "2026-06-05T00:00:00Z", "2026-06-04"],
    ["23:59", "2026-06-05T05:59:59Z", "2026-06-04"],
    ["00:00 del día siguiente", "2026-06-05T06:00:00Z", "2026-06-05"],
  ])("a las %s", (_label, instant, expected) => {
    expect(mexicoDay(new Date(instant))).toBe(expected);
  });

  it("acepta el texto de un timestamptz tal como lo devuelve la base", () => {
    expect(mexicoDay("2026-06-05T00:30:00+00:00")).toBe("2026-06-04");
  });

  it("cruza el fin de año", () => {
    expect(mexicoDay("2027-01-01T05:59:00Z")).toBe("2026-12-31");
  });

  // Hasta octubre de 2022 hubo horario de verano (UTC-5): un desfase fijo de
  // seis horas daría el 4 de julio.
  it("respeta el horario de verano de fechas anteriores a 2022", () => {
    expect(mexicoDay("2022-07-05T05:30:00Z")).toBe("2022-07-05");
  });
});

describe("storedDay", () => {
  it("devuelve una fecha simple sin tocarla", () => {
    expect(storedDay("2026-06-08")).toBe("2026-06-08");
  });

  // `invoices.invoice_date` es timestamptz pero guarda una fecha: medianoche UTC.
  it("no recorre al día anterior una fecha guardada como medianoche UTC", () => {
    expect(storedDay("2026-06-08T00:00:00+00:00")).toBe("2026-06-08");
  });
});

describe("addDays", () => {
  it.each([
    ["2026-06-08", 1, "2026-06-09"],
    ["2026-06-08", 0, "2026-06-08"],
    ["2026-06-30", 1, "2026-07-01"],
    ["2026-12-31", 1, "2027-01-01"],
    ["2027-01-01", -1, "2026-12-31"],
    ["2028-03-01", -1, "2028-02-29"],
  ])("%s + %i días", (day, n, expected) => {
    expect(addDays(storedDay(day), n)).toBe(expected);
  });
});
