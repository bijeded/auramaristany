"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ProgressLog } from "@/lib/content/queries";
import { lbToKg, kgToLb } from "@/lib/content/weight-units";
import { confirmSent, newerThanLog, recordSent, sentFormId } from "./sent-forms";

export type WeightUnit = "kg" | "lb";

// Invariante A1: los strings de peso del estado están en la unidad MOSTRADA
// (weightUnits por ejercicio); serializeExercises convierte a kg canónico al guardar.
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

// Quien monta el formulario le pone `key={todayFormKey(...)}`: `dayId` y
// `logDate` no cambian mientras viva, así que su estado nunca pasa a otro día.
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
            // El almacenamiento SIEMPRE es kg canónico (A1)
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
  // A1: unidad de entrada por ejercicio (solo sesión; la hidratación desde el
  // registro siempre es kg, y la de `left` trae sus valores con su unidad)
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
        // Invalida la Router Cache de Next: al volver al entrenamiento por
        // navegación interna, el RSC se re-renderiza con el existingLog recién
        // guardado (si no, se servía el payload cacheado con el form en blanco).
        //
        // Si el día ya cambió, refrescar aquí sustituiría el entrenamiento en
        // curso por el del día siguiente: se deja para cuando salga de la página.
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

  // Si al reabrir aquel guardado sigue sin confirmarse, pudo fallar sin nadie que
  // lo viera: se manda otra vez. Se mira al vencer el plazo, no al montar.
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
      // Lee la unidad vigente FUERA de los updaters (sin efectos dentro de ellos:
      // StrictMode los doble-invoca y una conversión doble corrompería el valor).
      const current = latestRef.current.weightUnits[exerciseId] ?? "kg";
      if (current === unit) return;

      const convert = unit === "lb" ? kgToLb : lbToKg;
      const isConvertible = (v: string) => v !== "" && !Number.isNaN(Number(v));

      // Updater puro: la conversión se recalcula dentro sin efectos laterales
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

      // Solo re-guarda si hubo valores que convertir (un flip en vacío no crea registro).
      // Decisión eager sobre el snapshot del ref — los updaters deben permanecer puros.
      // (El snapshot puede ser stale para un valor tecleado en el mismo tick; inofensivo:
      // ese updateSeries ya programó su propio save.)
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

  // Al salir: se guarda la edición que seguía en espera y se hace el refresh
  // pendiente. Por refs, para que sólo corra al desmontar y no en cada render.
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
