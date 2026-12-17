import { describe, it, expect } from "vitest";
import { historyMonth, historyMonthHref } from "@/lib/content/history-months";

// Como llegan de `getHistoryList`: del más reciente al más antiguo.
const log = (logDate: string) => ({ logDate });
const items = ["2026-12-15", "2026-12-01", "2026-11-30", "2026-11-02", "2026-09-10"].map(log);
const dates = (page: ReturnType<typeof historyMonth>) => page?.items.map((i) => i.logDate);

describe("historyMonth", () => {
  it.each([
    ["sin mes pedido", null],
    ["con un mes mal escrito", "diciembre"],
    ["con un mes imposible", "2026-13"],
    ["con un mes sin entrenamientos", "2026-10"],
    ["con un mes posterior a todos", "2027-01"],
    ["vacío", ""],
  ])("%s muestra el más reciente con entrenamientos", (_label, requested) => {
    const page = historyMonth(items, requested);
    expect(page?.month).toBe("2026-12");
    expect(dates(page)).toEqual(["2026-12-15", "2026-12-01"]);
  });

  it("sólo trae los del mes pedido, en el mismo orden, y el 30 de noviembre es de noviembre", () => {
    expect(dates(historyMonth(items, "2026-11"))).toEqual(["2026-11-30", "2026-11-02"]);
  });

  it.each([
    ["2026-12", "2026-11", null],
    ["2026-11", "2026-09", "2026-12"], // octubre no tiene: se salta
    ["2026-09", null, "2026-11"],
  ])("desde %s: anterior %s, siguiente %s", (month, previous, next) => {
    expect(historyMonth(items, month)).toMatchObject({ month, previous, next });
  });

  it("con un solo mes no hay a dónde moverse", () => {
    expect(historyMonth([log("2026-12-15")], null)).toMatchObject({ month: "2026-12", previous: null, next: null });
  });

  it("sin entrenamientos no hay mes", () => {
    expect(historyMonth([], "2026-12")).toBeNull();
  });
});

describe("historyMonthHref", () => {
  it("lleva al mes de esa fecha", () => {
    expect(historyMonthHref("2026-11-10")).toBe("/portal/history?mes=2026-11");
  });
});
