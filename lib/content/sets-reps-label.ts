// What an exercise asks for, in words. Timed when it has `work_seconds`, counted when not. A timed
// exercise may keep a leftover `reps`, so targets are always read through this file.
import { formatRestLabel } from "./rest-label";

export interface ExerciseTarget {
  sets: number;
  reps: string;
  work_seconds?: number | null;
}

// `reps` is free text: the noun is added only to a count or range ("4 series × AMRAP", never
// "× AMRAP repeticiones").
const REP_COUNT = /^\d+(\s*(?:a|-|–)\s*\d+)?$/i;

function formatSetsReps(sets: number, reps: string): string {
  const value = reps.trim();
  const base = `${sets} series`;
  if (!value) return base;
  if (REP_COUNT.test(value)) return `${base} × ${value} repeticiones`;
  return `${base} × ${value}`;
}

// Timed:   { volume: "3 series", activity: "45 seg" }
// Counted: { volume: "4 series × 12 repeticiones", activity: null }
export function describeTarget(ex: ExerciseTarget): { volume: string; activity: string | null } {
  if (ex.work_seconds != null) {
    return { volume: `${ex.sets} series`, activity: formatRestLabel(ex.work_seconds) };
  }
  return { volume: formatSetsReps(ex.sets, ex.reps), activity: null };
}

/**
 * Heading of the log box: "4 series de 12 reps" · "3 series de 45 seg". A value
 * that is not a repetition count gets no noun here either: "3 series × al fallo".
 */
export function logTarget(ex: ExerciseTarget): string {
  if (ex.work_seconds != null) return `${ex.sets} series de ${formatRestLabel(ex.work_seconds)}`;
  const reps = ex.reps.trim();
  return REP_COUNT.test(reps) ? `${ex.sets} series de ${reps} reps` : formatSetsReps(ex.sets, reps);
}

/** Seconds are never suggested as a number of repetitions. */
export function repsPlaceholder(ex: ExerciseTarget): string {
  return ex.work_seconds != null ? "0" : ex.reps;
}
