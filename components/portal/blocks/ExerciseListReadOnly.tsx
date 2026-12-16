import { formatRestLabel } from "@/lib/content/rest-label";
import { describeTarget } from "@/lib/content/sets-reps-label";

export interface ReadOnlyExercise {
  id: string;
  name: string;
  sets: number;
  reps: string;
  work_seconds?: number;
  rest_seconds?: number;
  notes?: string;
  video_url?: string;
  metrics?: string[];
}

interface ExerciseListReadOnlyContent {
  exercises: ReadOnlyExercise[];
}

export function ExerciseListReadOnly({ content }: { content: ExerciseListReadOnlyContent }) {
  const exercises = content?.exercises ?? [];

  if (exercises.length === 0) return null;

  return (
    <div className="mb-6 flex flex-col gap-3">
      {exercises.map((ex) => {
        const target = describeTarget(ex);
        return (
          <div
            key={ex.id}
            className="rounded-xl p-4"
            style={{
              background: "#fff",
              border: "1.5px solid var(--gris-linea)",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <p className="font-head" style={{ fontSize: 16, fontWeight: 600 }}>
              {ex.name}
            </p>

            <p
              className="font-body mt-1"
              style={{ fontSize: 13, color: "var(--gris-texto)", overflowWrap: "break-word" }}
            >
              Meta: {target.volume}
              {target.activity && <> · Actividad {target.activity}</>}
              {ex.rest_seconds != null && <> · Descanso {formatRestLabel(ex.rest_seconds)}</>}
            </p>

            {ex.notes && (
              <p
                className="font-body mt-2"
                style={{ fontSize: 13, color: "var(--gris-texto)", fontStyle: "italic" }}
              >
                {ex.notes}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
