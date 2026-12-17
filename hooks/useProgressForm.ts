"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ProgressLog } from "@/lib/content/queries";
import { lbToKg, kgToLb } from "@/lib/content/weight-units";
import { confirmSent, newerThanLog, recordSent, sentFormId } from "./sent-forms";

export type WeightUnit = "kg" | "lb";

// Los pesos del estado están en la unidad mostrada; `serializeExercises` los pasa a kg al guardar.
export interface ExerciseSeriesEntry {
  reps_done: string;
  weight_kg: string;
}

export interface ExerciseFormState {
  completed: boolean;
  series: ExerciseSeriesEntry[];
}

// "stale": el servidor ya no acepta la fecha de este formulario (409).
export type SaveStatus = "idle" | "saving" | "saved" | "error" | "stale";

// Quien lo monta le pone `key={todayFormKey(...)}`: su estado nunca pasa a otro día.
interface Params {
  dayId: string;
  logDate: string; // "YYYY-MM-DD" — la fecha en la que se abrió
  subscriptionId: string;
  existingLog: ProgressLog | null;
  exercises: { id: string; sets: number }[];
}

type SavedEntry = {
  completed?: boolean;
  series?: Array<{ reps_done?: number | null; weight_kg?: number | null }>;
};

function initFromLog(
  exerciseDefs: { id: string; sets: number }[],
  log: ProgressLog | null
): Record<string, ExerciseFormState> {
  const saved = (log?.exercises_done ?? {}) as Record<string, SavedEntry>;
  return Object.fromEntries(
    exerciseDefs.map(({ id, sets }) => {
      const s = saved[id];
      return [
        id,
        {
          completed: s?.completed ?? false,
          series: Array.from({ length: sets }, (_, i) => ({
            reps_done: s?.series?.[i]?.reps_done != null ? String(s.series![i].reps_done) : "",
            weight_kg: s?.series?.[i]?.weight_kg != null ? String(s.series![i].weight_kg) : "",
          })),
        },
      ];
    })
  );
}

function serializeExercises(
  exercises: Record<string, ExerciseFormState>,
  weightUnits: Record<string, WeightUnit>
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(exercises).map(([id, s]) => {
      const inLb = weightUnits[id] === "lb";
      return [
        id,
        {
          completed: s.completed,
          series: s.series.map((sv) => ({
            reps_done: sv.reps_done !== "" ? Number(sv.reps_done) : null,
            // Se guarda siempre en kg.
            weight_kg:
              sv.weight_kg !== ""
                ? inLb
                  ? lbToKg(Number(sv.weight_kg))
                  : Number(sv.weight_kg)
                : null,
          })),
        },
      ];
    })
  );
}

export function useProgressForm({
  dayId,
  logDate,
  subscriptionId,
  existingLog,
  exercises: exerciseDefs,
}: Params) {
  // Lo que dejó al salir, si el servidor todavía no lo tenía al renderizar.
  const formId = sentFormId({ subscriptionId, dayId, logDate });
  const [left] = useState(() => newerThanLog(formId, existingLog));
  const [openedOn] = useState(existingLog?.updated_at ?? null);
  const [exercises, setExercises] = useState<Record<string, ExerciseFormState>>(
    () => ({ ...initFromLog(exerciseDefs, existingLog), ...left?.exercises })
  );
  const [generalNotes, setGeneralNotes] = useState(
    left?.generalNotes ?? existingLog?.general_notes ?? ""
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  // Unidad de entrada por ejercicio, sólo en la sesión.
  const [weightUnits, setWeightUnits] = useState<Record<string, WeightUnit>>(
    left?.weightUnits ?? {}
  );
  const router = useRouter();

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestRef = useRef({ exercises, generalNotes, weightUnits });
  const mountedRef = useRef(true);
  const staleRef = useRef(false);
  const refreshOwedRef = useRef(false);

  useEffect(() => {
    latestRef.current = { exercises, generalNotes, weightUnits };
  }, [exercises, generalNotes, weightUnits]);

  const save = useCallback(async () => {
    setSaveStatus("saving");
    const { exercises: ex, generalNotes: notes, weightUnits: units } = latestRef.current;
    const completed = Object.values(ex).every((s) => s.completed);
    const sent = recordSent(formId, latestRef.current, openedOn);

    try {
      const res = await fetch("/api/portal/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dayId,
          logDate,
          subscriptionId,
          exercisesDone: serializeExercises(ex, units),
          generalNotes: notes,
          completed,
        }),
      });
      if (res.ok) {
        const { isCurrentDay, savedAt } = (await res.json()) as {
          isCurrentDay: boolean;
          savedAt: string;
        };
        confirmSent(formId, sent, savedAt);
        setSaveStatus("saved");
        // Invalida la Router Cache para que volver muestre lo guardado. Si el día ya cambió, se deja para
        // cuando salga: refrescar cambiaría el entrenamiento en curso por el siguiente.
        if (isCurrentDay || !mountedRef.current) router.refresh();
        else refreshOwedRef.current = true;
      } else if (res.status === 409) {
        staleRef.current = true;
        setSaveStatus("stale");
      } else {
        setSaveStatus("error");
      }
    } catch {
      setSaveStatus("error");
    }
  }, [dayId, logDate, subscriptionId, formId, openedOn, router]);

  const scheduleSave = useCallback(() => {
    // Una fecha vencida no vuelve a ser válida: el aviso se queda a la vista.
    if (staleRef.current) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setSaveStatus("idle");
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      save();
    }, 1500);
  }, [save]);

  // Un guardado anterior aún sin confirmar pudo fallar sin que nadie lo viera: se reenvía al vencer el plazo.
  useEffect(() => {
    if (!left || left.savedAt !== null) return;
    const timer = setTimeout(() => {
      if (left.savedAt === null && debounceRef.current === null) save();
    }, 1500);
    return () => clearTimeout(timer);
  }, [left, save]);

  /** Cambia un formulario vencido por el de hoy. */
  const openToday = useCallback(() => router.refresh(), [router]);

  const updateCompleted = useCallback(
    (exerciseId: string, completed: boolean) => {
      setExercises((prev) => ({
        ...prev,
        [exerciseId]: { ...(prev[exerciseId] ?? { series: [] }), completed },
      }));
      scheduleSave();
    },
    [scheduleSave]
  );

  const updateSeries = useCallback(
    (
      exerciseId: string,
      index: number,
      field: keyof ExerciseSeriesEntry,
      value: string
    ) => {
      setExercises((prev) => {
        const ex = prev[exerciseId] ?? { completed: false, series: [] };
        const newSeries = [...ex.series];
        newSeries[index] = {
          ...(newSeries[index] ?? { reps_done: "", weight_kg: "" }),
          [field]: value,
        };
        return { ...prev, [exerciseId]: { ...ex, series: newSeries } };
      });
      scheduleSave();
    },
    [scheduleSave]
  );

  const setWeightUnit = useCallback(
    (exerciseId: string, unit: WeightUnit) => {
      // La unidad se lee fuera de los updaters: StrictMode los invoca dos veces y convertiría dos veces.
      const current = latestRef.current.weightUnits[exerciseId] ?? "kg";
      if (current === unit) return;

      const convert = unit === "lb" ? kgToLb : lbToKg;
      const isConvertible = (v: string) => v !== "" && !Number.isNaN(Number(v));

      setExercises((prev) => {
        const ex = prev[exerciseId];
        if (!ex) return prev;
        return {
          ...prev,
          [exerciseId]: {
            ...ex,
            series: ex.series.map((sv) =>
              isConvertible(sv.weight_kg)
                ? { ...sv, weight_kg: String(convert(Number(sv.weight_kg))) }
                : sv
            ),
          },
        };
      });
      setWeightUnits((prevUnits) => ({ ...prevUnits, [exerciseId]: unit }));

      // Sólo re-guarda si había valores que convertir. Se decide sobre el ref, fuera del updater.
      const snapshot = latestRef.current.exercises[exerciseId];
      if (snapshot?.series.some((sv) => isConvertible(sv.weight_kg))) scheduleSave();
    },
    [scheduleSave]
  );

  const updateGeneralNotes = useCallback(
    (notes: string) => {
      setGeneralNotes(notes);
      scheduleSave();
    },
    [scheduleSave]
  );

  // Al salir: guarda la edición pendiente y hace el refresh pendiente, sólo al desmontar.
  const onLeaveRef = useRef(() => {});
  useEffect(() => {
    onLeaveRef.current = () => {
      if (refreshOwedRef.current) {
        refreshOwedRef.current = false;
        router.refresh();
      }
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
        save();
      }
    };
  }, [save, router]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      onLeaveRef.current();
    };
  }, []);

  return {
    exercises,
    generalNotes,
    saveStatus,
    weightUnits,
    updateCompleted,
    updateSeries,
    updateGeneralNotes,
    setWeightUnit,
    openToday,
  };
}
