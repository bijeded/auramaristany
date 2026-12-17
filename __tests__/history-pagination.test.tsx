import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useSyncExternalStore } from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import type { HistoryListItem, HistoryLogDetail } from "@/lib/content/history";
import type { PerfExercise } from "@/lib/content/history-helpers";

// Next avisa a `useSearchParams` cuando cambia la dirección con `replaceState`.
const listeners = new Set<() => void>();
vi.mock("next/navigation", () => ({
  useSearchParams: () =>
    new URLSearchParams(
      useSyncExternalStore(
        (l) => { listeners.add(l); return () => listeners.delete(l); },
        () => window.location.search
      )
    ),
  usePathname: () => "/portal/history",
}));

import { PerformanceTab } from "@/components/portal/PerformanceTab";
import { HistoryDayView } from "@/components/portal/HistoryDayView";

const originalReplace = window.history.replaceState.bind(window.history);
const push = vi.spyOn(window.history, "pushState");
vi.spyOn(window.history, "replaceState").mockImplementation((...args) => {
  originalReplace(...args);
  listeners.forEach((l) => l());
});

const item = (logDate: string): HistoryListItem => ({
  logId: logDate, logDate, dayTitle: `Día ${logDate}`, workoutFocus: null, doneCount: 5, totalCount: 5,
});
const threeMonths = ["2026-12-15", "2026-11-30", "2026-11-02", "2026-10-22"].map(item);
const perf = (name: string): PerfExercise => ({ exerciseId: name, name, metrics: ["reps_done", "weight_kg"], points: [] });

const rows = () => screen.queryAllByRole("link").map((a) => a.getAttribute("href")!.split("/").pop());
const previous = () => screen.getByRole("button", { name: "Mes anterior" });
const next = () => screen.getByRole("button", { name: "Mes siguiente" });

beforeEach(() => { originalReplace(null, "", "/portal/history"); push.mockClear(); });
afterEach(cleanup);

describe("Historial de ejercicios por mes", () => {
  it("abre en el mes más reciente y se mueve de mes en mes", () => {
    render(<PerformanceTab performance={[]} history={threeMonths} />);
    expect(screen.getByRole("status").textContent).toBe("Diciembre de 2026");
    expect(rows()).toEqual(["2026-12-15"]);
    expect(next()).toHaveProperty("disabled", true);

    fireEvent.click(previous());
    expect(screen.getByRole("status").textContent).toBe("Noviembre de 2026");
    expect(rows()).toEqual(["2026-11-30", "2026-11-02"]);

    fireEvent.click(previous());
    expect(rows()).toEqual(["2026-10-22"]);
    expect(previous()).toHaveProperty("disabled", true);

    fireEvent.click(next());
    expect(rows()).toEqual(["2026-11-30", "2026-11-02"]);
  });

  it("deja el mes en la dirección sin apilar historial del navegador", () => {
    render(<PerformanceTab performance={[]} history={threeMonths} />);
    fireEvent.click(previous());
    expect(window.location.search).toBe("?mes=2026-11");
    expect(push).not.toHaveBeenCalled();
  });

  it("abre en el mes de la dirección", () => {
    originalReplace(null, "", "/portal/history?mes=2026-10");
    render(<PerformanceTab performance={[]} history={threeMonths} />);
    expect(rows()).toEqual(["2026-10-22"]);
  });

  it("con un solo mes enseña su nombre sin controles", () => {
    render(<PerformanceTab performance={[]} history={[item("2026-12-15")]} />);
    expect(screen.getByRole("status").textContent).toBe("Diciembre de 2026");
    expect(screen.queryByRole("button", { name: /^Mes / })).toBeNull();
  });

  it("sin entrenamientos conserva su mensaje, sin mes", () => {
    render(<PerformanceTab performance={[]} history={[]} />);
    expect(screen.getByText("Todavía no tienes entrenamientos registrados.")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("cambiar de mes no toca la gráfica", () => {
    render(<PerformanceTab performance={[perf("Sentadilla"), perf("Remo")]} history={threeMonths} />);
    fireEvent.click(screen.getByRole("button", { name: "Remo" }));
    fireEvent.click(screen.getByRole("button", { name: "Peso" }));
    const style = (name: string) => screen.getByRole("button", { name }).getAttribute("style");
    const before = [style("Remo"), style("Peso")];
    expect(style("Remo")).not.toBe(style("Sentadilla"));

    fireEvent.click(previous());
    expect([style("Remo"), style("Peso")]).toEqual(before);
  });
});

describe("Volver al historial", () => {
  it("regresa al mes del entrenamiento", () => {
    const detail: HistoryLogDetail = {
      logId: "l1", logDate: "2026-11-10",
      day: { id: "d1", title: "Tren superior", workout_focus: null, duration_minutes: null, day_of_week: "martes" },
      blocks: [], exercisesDone: null, generalNotes: null,
    };
    render(<HistoryDayView detail={detail} />);
    expect(screen.getByRole("link", { name: "Volver al historial" }).getAttribute("href")).toBe("/portal/history?mes=2026-11");
  });
});
