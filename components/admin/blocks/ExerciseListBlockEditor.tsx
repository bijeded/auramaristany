"use client";
import { Trash2, Plus } from "lucide-react";
import {
  MAX_WORK_SECONDS, MIN_WORK_SECONDS, TARGET_KINDS, newExercise, targetKind, withTargetKind,
  type EditorExercise as Exercise, type TargetKind,
} from "@/lib/admin/exercise-target";

export function ExerciseListBlockEditor({
  content, onChange,
}: {
  content: { exercises?: Exercise[] };
  onChange: (c: { exercises: Exercise[] }) => void;
}) {
  const exercises = content.exercises ?? [];

  const update = (next: Exercise[]) => onChange({ exercises: next });
  const setField = (i: number, patch: Partial<Exercise>) =>
    update(exercises.map((e, idx) => (idx === i ? { ...e, ...patch } : e)));
  const toggleMetric = (i: number, metric: string, on: boolean) => {
    const cur = exercises[i].metrics;
    setField(i, { metrics: on ? (cur.includes(metric) ? cur : [...cur, metric]) : cur.filter((m) => m !== metric) });
  };
  const add = () => update([...exercises, newExercise()]);

  const input = "rounded-lg border px-2 py-1.5 font-body text-sm";
  const border = { borderColor: "var(--gris-linea)" };
  const target = { ...border, minHeight: 44 };

  return (
    <div className="space-y-3">
      {exercises.map((ex, i) => (
        <div key={ex.id} className="rounded-lg border p-3 space-y-2" style={border}>
          <div className="flex justify-between items-center">
            <input className={`${input} flex-1`} style={border} placeholder="Nombre del ejercicio"
              value={ex.name} onChange={(e) => setField(i, { name: e.target.value })} />
            <button type="button" onClick={() => update(exercises.filter((_, idx) => idx !== i))}
              className="ml-2 text-[var(--gris-texto)]"><Trash2 size={15} /></button>
          </div>
          <div className="flex gap-3 flex-wrap items-end">
            <label className="flex flex-col gap-1 font-body" style={{ fontSize: 12, color: "var(--gris-texto)" }}>
              Medida
              {/* height, not minHeight: Safari ignores min-height on a native select. */}
              <select className={input} style={{ ...border, height: 44 }} value={targetKind(ex)}
                onChange={(e) => update(exercises.map((x, idx) => (idx === i ? withTargetKind(x, e.target.value as TargetKind) : x)))}>
                {TARGET_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 font-body" style={{ fontSize: 12, color: "var(--gris-texto)" }}>
              Series
              <input className={`${input} w-20`} style={target} type="number"
                value={ex.sets} onChange={(e) => setField(i, { sets: Number(e.target.value) })} />
            </label>
            {targetKind(ex) === "time" ? (
              <label className="flex flex-col gap-1 font-body" style={{ fontSize: 12, color: "var(--gris-texto)" }}>
                Actividad (seg)
                <input className={`${input} w-24`} style={target} type="number" min={MIN_WORK_SECONDS} max={MAX_WORK_SECONDS}
                  value={ex.work_seconds || ""} onChange={(e) => setField(i, { work_seconds: Number(e.target.value) })} />
              </label>
            ) : (
              <label className="flex flex-col gap-1 font-body" style={{ fontSize: 12, color: "var(--gris-texto)" }}>
                Repeticiones
                <input className={`${input} w-24`} style={target}
                  value={ex.reps} onChange={(e) => setField(i, { reps: e.target.value })} />
              </label>
            )}
            <label className="flex flex-col gap-1 font-body" style={{ fontSize: 12, color: "var(--gris-texto)" }}>
              Descanso (seg)
              <input className={`${input} w-28`} style={target} type="number"
                value={ex.rest_seconds} onChange={(e) => setField(i, { rest_seconds: Number(e.target.value) })} />
            </label>
          </div>
          <input className={`${input} w-full`} style={border} placeholder="Notas del coach"
            value={ex.notes} onChange={(e) => setField(i, { notes: e.target.value })} />
          <input className={`${input} w-full`} style={border} placeholder="URL de video demo (opcional)"
            value={ex.video_url} onChange={(e) => setField(i, { video_url: e.target.value })} />
          <div className="flex gap-4 text-sm font-body">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={ex.metrics.includes("reps_done")}
                onChange={(e) => toggleMetric(i, "reps_done", e.target.checked)} /> Registrar reps
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={ex.metrics.includes("weight_kg")}
                onChange={(e) => toggleMetric(i, "weight_kg", e.target.checked)} /> Registrar peso (kg)
            </label>
          </div>
        </div>
      ))}
      <button type="button" onClick={add}
        className="flex items-center gap-1.5 text-sm font-body" style={{ color: "var(--lavanda-dark)" }}>
        <Plus size={15} /> Agregar ejercicio
      </button>
    </div>
  );
}
