// How an exercise is measured in the editor. The whole state is `work_seconds`:
// present = timed, absent = counted (see lib/content/sets-reps-label.ts, which
// reads it on the portal side). `reps` survives a change to timed, so changing
// back restores it.

export const MIN_WORK_SECONDS = 1;
export const MAX_WORK_SECONDS = 3600;
const DEFAULT_WORK_SECONDS = 45;

export const TARGET_KINDS = [
  { value: "time", label: "Por tiempo" },
  { value: "reps", label: "Por repeticiones" },
] as const;
export type TargetKind = (typeof TARGET_KINDS)[number]["value"];

export interface EditorExercise {
  id: string; name: string; sets: number; reps: string; work_seconds?: number;
  rest_seconds: number; notes: string; video_url: string; metrics: string[];
}

export function newExercise(): EditorExercise {
  return {
    id: crypto.randomUUID(), name: "", sets: 3, reps: "12", work_seconds: DEFAULT_WORK_SECONDS,
    rest_seconds: 60, notes: "", video_url: "", metrics: ["reps_done"],
  };
}

export function targetKind(ex: Pick<EditorExercise, "work_seconds">): TargetKind {
  return ex.work_seconds != null ? "time" : "reps";
}

/** "45" repetitions become 45 seconds: that is how timed exercises used to be captured. */
function secondsFromReps(reps: string): number {
  const value = reps.trim();
  const seconds = /^\d+$/.test(value) ? Number(value) : 0;
  return seconds >= MIN_WORK_SECONDS && seconds <= MAX_WORK_SECONDS ? seconds : DEFAULT_WORK_SECONDS;
}

export function withTargetKind(ex: EditorExercise, kind: TargetKind): EditorExercise {
  if (kind === targetKind(ex)) return ex;
  return { ...ex, work_seconds: kind === "time" ? secondsFromReps(ex.reps) : undefined };
}
