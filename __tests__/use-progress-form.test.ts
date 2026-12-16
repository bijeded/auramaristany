import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

// Mock de next/navigation: capturamos router.refresh().
const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

import { useProgressForm } from "@/hooks/useProgressForm";
import { sentForms } from "@/hooks/sent-forms";

const baseParams = {
  dayId: "day-1",
  logDate: "2026-12-15",
  subscriptionId: "sub-1",
  existingLog: null,
  exercises: [{ id: "ex-1", sets: 3 }],
};

// Respuesta de la ruta tras guardar.
const SAVED_AT = "2026-12-15T18:00:05.123456+00:00";
const saved = (isCurrentDay = true) => ({
  ok: true,
  status: 200,
  json: async () => ({ id: "log-1", isCurrentDay, savedAt: SAVED_AT }),
});

beforeEach(() => {
  sentForms.clear();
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
// Volver a abrir antes de que el servidor tenga lo último
// ---------------------------------------------------------------------------

describe("useProgressForm — reabrir justo después de salir", () => {
  const log = (general_notes: string, updated_at: string) => ({
    id: "log-1", completed: false, exercises_done: null, general_notes, updated_at,
  });
  const flush = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

  /** Escribe una nota, un peso en lb y sale antes del autoguardado. */
  const typeAndLeave = () => {
    const form = renderHook(() => useProgressForm(baseParams));
    act(() => form.result.current.setWeightUnit("ex-1", "lb"));
    act(() => form.result.current.updateSeries("ex-1", 0, "weight_kg", "55"));
    act(() => form.result.current.updateGeneralNotes("lo último"));
    form.unmount();
  };

  it("con el guardado en camino enseña lo que dejó, en su unidad", () => {
    global.fetch = vi.fn(() => new Promise(() => {})) as unknown as typeof fetch;
    typeAndLeave();

    const { result } = renderHook(() => useProgressForm(baseParams));

    expect(result.current.generalNotes).toBe("lo último");
    expect(result.current.exercises["ex-1"].series[0].weight_kg).toBe("55");
    expect(result.current.weightUnits["ex-1"]).toBe("lb");
  });

  it.each([
    ["sin registro", null],
    ["con un registro anterior al guardado", log("vieja", "2026-12-15T18:00:01+00:00")],
  ])("guardado ya, pero la página llegó %s: enseña lo que dejó y no guarda otra vez", async (_label, existingLog) => {
    const fetchMock = vi.fn().mockResolvedValue(saved());
    global.fetch = fetchMock as unknown as typeof fetch;
    typeAndLeave();
    await flush();

    const { result } = renderHook(() => useProgressForm({ ...baseParams, existingLog }));
    await flush(1500);

    expect(result.current.generalNotes).toBe("lo último");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["el mismo guardado", SAVED_AT],
    ["uno posterior, de otro dispositivo", "2026-12-15T19:00:00+00:00"],
  ])("si el servidor ya tiene %s, manda el servidor", async (_label, updated_at) => {
    global.fetch = vi.fn().mockResolvedValue(saved()) as unknown as typeof fetch;
    typeAndLeave();
    await flush();

    const { result } = renderHook(() =>
      useProgressForm({ ...baseParams, existingLog: log("del servidor", updated_at) })
    );

    expect(result.current.generalNotes).toBe("del servidor");
  });

  it("si el guardado falló y luego guardó en otro dispositivo, manda el otro y no lo pisa", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    global.fetch = fetchMock as unknown as typeof fetch;
    typeAndLeave();
    await flush();

    const { result } = renderHook(() =>
      useProgressForm({ ...baseParams, existingLog: log("de la computadora", "2026-12-15T19:00:00+00:00") })
    );
    await flush(1500);

    expect(result.current.generalNotes).toBe("de la computadora");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("con un guardado confirmado y el último en camino, el registro del primero no tapa lo último", async () => {
    let confirmFirst = (_: unknown) => {};
    global.fetch = vi.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { confirmFirst = resolve; }))
      .mockImplementation(() => new Promise(() => {})) as unknown as typeof fetch;
    const form = renderHook(() => useProgressForm(baseParams));
    act(() => form.result.current.updateGeneralNotes("primero"));
    await flush(1500);
    act(() => form.result.current.updateGeneralNotes("primero y lo último"));
    form.unmount();
    confirmFirst(saved());
    await flush();

    const { result } = renderHook(() =>
      useProgressForm({ ...baseParams, existingLog: log("primero", SAVED_AT) })
    );

    expect(result.current.generalNotes).toBe("primero y lo último");
  });

  it("abierto sobre el registro de otro dispositivo, lo último en camino se conserva", async () => {
    const fromOther = log("de la computadora", "2026-12-15T19:00:00+00:00");
    global.fetch = vi.fn().mockResolvedValueOnce(saved()).mockImplementation(() => new Promise(() => {})) as unknown as typeof fetch;
    typeAndLeave();
    await flush();
    const form = renderHook(() => useProgressForm({ ...baseParams, existingLog: fromOther }));
    act(() => form.result.current.updateGeneralNotes("de la computadora y más"));
    form.unmount();

    const { result } = renderHook(() => useProgressForm({ ...baseParams, existingLog: fromOther }));

    expect(result.current.generalNotes).toBe("de la computadora y más");
  });

  it("un ejercicio añadido mientras tanto también está en el formulario", () => {
    global.fetch = vi.fn(() => new Promise(() => {})) as unknown as typeof fetch;
    typeAndLeave();

    const exercises = [...baseParams.exercises, { id: "ex-2", sets: 1 }];
    const { result } = renderHook(() => useProgressForm({ ...baseParams, exercises }));

    expect(Object.keys(result.current.exercises)).toEqual(["ex-1", "ex-2"]);
    expect(result.current.exercises["ex-1"].series[0].weight_kg).toBe("55");
  });

  it("si el guardado de salida falló, conserva lo escrito y lo vuelve a intentar", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false, status: 500 }).mockResolvedValue(saved());
    global.fetch = fetchMock as unknown as typeof fetch;
    typeAndLeave();
    await flush();

    const { result } = renderHook(() => useProgressForm(baseParams));
    expect(result.current.generalNotes).toBe("lo último");
    await flush(1500);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({ generalNotes: "lo último" });
    expect(result.current.saveStatus).toBe("saved");
  });

  it.each([
    ["otro día", { dayId: "day-2" }],
    ["otra fecha", { logDate: "2026-12-22" }],
    ["otra suscripción", { subscriptionId: "sub-2" }],
  ])("%s nunca lo ve", (_label, other) => {
    global.fetch = vi.fn(() => new Promise(() => {})) as unknown as typeof fetch;
    typeAndLeave();

    const { result } = renderHook(() => useProgressForm({ ...baseParams, ...other }));

    expect(result.current.generalNotes).toBe("");
    expect(result.current.exercises["ex-1"].series[0].weight_kg).toBe("");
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
