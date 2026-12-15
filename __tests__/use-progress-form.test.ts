import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

// Mock de next/navigation: capturamos router.refresh().
const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

import { useProgressForm } from "@/hooks/useProgressForm";

const baseParams = {
  dayId: "day-1",
  logDate: "2026-12-15",
  subscriptionId: "sub-1",
  existingLog: null,
  exercises: [{ id: "ex-1", sets: 3 }],
};

// Respuesta de la ruta tras guardar.
const saved = (isCurrentDay = true) => ({
  ok: true,
  status: 200,
  json: async () => ({ id: "log-1", isCurrentDay }),
});

beforeEach(() => {
  refreshMock.mockClear();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useProgressForm — refresca /portal/today tras guardar (bug: form en blanco al volver)", () => {
  it("llama router.refresh() tras un guardado exitoso (invalida la Router Cache)", async () => {
    global.fetch = vi.fn().mockResolvedValue(saved()) as unknown as typeof fetch;
    const { result } = renderHook(() => useProgressForm(baseParams));

    act(() => {
      result.current.updateGeneralNotes("nota de hoy");
    });
    // dispara el debounce (1500ms) y deja resolver el fetch
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/portal/progress",
      expect.objectContaining({ method: "POST" })
    );
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("NO llama router.refresh() si el guardado falla", async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 }) as unknown as typeof fetch;
    const { result } = renderHook(() => useProgressForm(baseParams));

    act(() => {
      result.current.updateGeneralNotes("nota de hoy");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });

    expect(refreshMock).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// El formulario pertenece al día y la fecha en que se abrió
// ---------------------------------------------------------------------------

describe("useProgressForm — fecha del formulario y cambio de día", () => {
  const autosave = () =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });

  it("envía la fecha en la que se abrió el formulario", async () => {
    const fetchMock = vi.fn().mockResolvedValue(saved());
    global.fetch = fetchMock as unknown as typeof fetch;
    const { result } = renderHook(() => useProgressForm(baseParams));

    act(() => result.current.updateGeneralNotes("nota"));
    await autosave();

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      dayId: "day-1",
      logDate: "2026-12-15",
    });
  });

  it("si el día ya cambió, no refresca hasta salir de la página", async () => {
    global.fetch = vi.fn().mockResolvedValue(saved(false)) as unknown as typeof fetch;
    const { result, unmount } = renderHook(() => useProgressForm(baseParams));

    act(() => result.current.updateGeneralNotes("nota"));
    await autosave();

    expect(result.current.saveStatus).toBe("saved");
    expect(refreshMock).not.toHaveBeenCalled();

    unmount();
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("al salir con una edición pendiente, la guarda una vez en su día", async () => {
    const fetchMock = vi.fn().mockResolvedValue(saved());
    global.fetch = fetchMock as unknown as typeof fetch;
    const { result, unmount } = renderHook(() => useProgressForm(baseParams));

    act(() => result.current.updateGeneralNotes("última nota"));
    unmount();
    await autosave();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      dayId: "day-1",
      logDate: "2026-12-15",
      generalNotes: "última nota",
    });
    // El guardado terminó ya fuera de la página: la caché se invalida igual.
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("si el guardado de salida cae en un día ya cambiado, también refresca", async () => {
    global.fetch = vi.fn().mockResolvedValue(saved(false)) as unknown as typeof fetch;
    const { result, unmount } = renderHook(() => useProgressForm(baseParams));

    act(() => result.current.updateGeneralNotes("última nota"));
    unmount();
    await autosave();

    expect(refreshMock).toHaveBeenCalledTimes(1);
  });

  it("al salir sin ediciones no guarda nada", async () => {
    const fetchMock = vi.fn().mockResolvedValue(saved());
    global.fetch = fetchMock as unknown as typeof fetch;
    const { unmount } = renderHook(() => useProgressForm(baseParams));

    unmount();
    await autosave();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("no repite al salir un guardado que ya se hizo", async () => {
    const fetchMock = vi.fn().mockResolvedValue(saved());
    global.fetch = fetchMock as unknown as typeof fetch;
    const { result, unmount } = renderHook(() => useProgressForm(baseParams));

    act(() => result.current.updateGeneralNotes("nota"));
    await autosave();
    unmount();
    await autosave();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("un 409 deja el formulario vencido: avisa, conserva lo escrito y deja de guardar", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 409 });
    global.fetch = fetchMock as unknown as typeof fetch;
    const { result, unmount } = renderHook(() => useProgressForm(baseParams));

    act(() => result.current.updateGeneralNotes("nota tardía"));
    await autosave();

    expect(result.current.saveStatus).toBe("stale");
    expect(result.current.generalNotes).toBe("nota tardía");
    expect(refreshMock).not.toHaveBeenCalled();

    // Un formulario vencido no vuelve a ser válido: el aviso se queda.
    act(() => result.current.updateGeneralNotes("nota tardía y más"));
    expect(result.current.saveStatus).toBe("stale");
    expect(result.current.generalNotes).toBe("nota tardía y más");
    await autosave();
    unmount();
    await autosave();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("openToday refresca la página", () => {
    const { result } = renderHook(() => useProgressForm(baseParams));

    act(() => result.current.openToday());

    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// A1 — unidad kg/lb por ejercicio (estado siempre visible en la unidad elegida;
// el payload guardado SIEMPRE va en kg)
// ---------------------------------------------------------------------------

describe("useProgressForm — unidad de peso kg/lb", () => {
  it("por defecto la unidad es kg y el payload va tal cual", async () => {
    const fetchMock = vi.fn().mockResolvedValue(saved());
    global.fetch = fetchMock as unknown as typeof fetch;
    const { result } = renderHook(() => useProgressForm(baseParams));

    act(() => {
      result.current.updateSeries("ex-1", 0, "weight_kg", "20");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(result.current.weightUnits["ex-1"] ?? "kg").toBe("kg");
    expect(body.exercisesDone["ex-1"].series[0].weight_kg).toBe(20);
  });

  it("setWeightUnit a lb convierte los valores tecleados in place (kg → lb)", () => {
    global.fetch = vi.fn().mockResolvedValue(saved()) as unknown as typeof fetch;
    const { result } = renderHook(() => useProgressForm(baseParams));

    act(() => {
      result.current.updateSeries("ex-1", 0, "weight_kg", "24.9");
      result.current.setWeightUnit("ex-1", "lb");
    });

    expect(result.current.weightUnits["ex-1"]).toBe("lb");
    expect(result.current.exercises["ex-1"].series[0].weight_kg).toBe("54.9");
    // input vacío permanece vacío
    expect(result.current.exercises["ex-1"].series[1].weight_kg).toBe("");
  });

  it("con unidad lb, el payload guardado se convierte a kg", async () => {
    const fetchMock = vi.fn().mockResolvedValue(saved());
    global.fetch = fetchMock as unknown as typeof fetch;
    const { result } = renderHook(() => useProgressForm(baseParams));

    act(() => {
      result.current.setWeightUnit("ex-1", "lb");
    });
    act(() => {
      result.current.updateSeries("ex-1", 0, "weight_kg", "55");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });

    const body = JSON.parse(fetchMock.mock.calls.at(-1)![1].body);
    expect(body.exercisesDone["ex-1"].series[0].weight_kg).toBe(24.9);
  });

  it("round-trip lb → kg vuelve al valor original", () => {
    global.fetch = vi.fn().mockResolvedValue(saved()) as unknown as typeof fetch;
    const { result } = renderHook(() => useProgressForm(baseParams));

    act(() => {
      result.current.updateSeries("ex-1", 0, "weight_kg", "24.9");
      result.current.setWeightUnit("ex-1", "lb");
    });
    act(() => {
      result.current.setWeightUnit("ex-1", "kg");
    });

    expect(result.current.exercises["ex-1"].series[0].weight_kg).toBe("24.9");
  });
});

// Regresión: StrictMode doble-invoca updaters — la conversión no debe aplicarse 2 veces
import { StrictMode, createElement, type ReactNode } from "react";

describe("useProgressForm — setWeightUnit bajo StrictMode", () => {
  it("convierte una sola vez aunque los updaters se doble-invoquen", () => {
    global.fetch = vi.fn().mockResolvedValue(saved()) as unknown as typeof fetch;
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(StrictMode, null, children);
    const { result } = renderHook(() => useProgressForm(baseParams), { wrapper });

    act(() => {
      result.current.updateSeries("ex-1", 0, "weight_kg", "24.9");
    });
    act(() => {
      result.current.setWeightUnit("ex-1", "lb");
    });

    expect(result.current.exercises["ex-1"].series[0].weight_kg).toBe("54.9");
  });
});
