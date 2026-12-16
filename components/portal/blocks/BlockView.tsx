"use client";
import { TextBlock } from "./TextBlock";
import { YoutubeBlock } from "./YoutubeBlock";
import { PdfBlock } from "./PdfBlock";
import { ImageBlock } from "./ImageBlock";
import { CardioZoneBlock } from "./CardioZoneBlock";
import { AgendarBlock } from "./AgendarBlock";
import { ExerciseListReadOnly, type ReadOnlyExercise } from "./ExerciseListReadOnly";
import { ExerciseListLogged } from "./ExerciseListLogged";
import type { ExercisesDone } from "@/lib/content/history-helpers";

export interface ViewBlock {
  id: string;
  block_type: string;
  content: Record<string, unknown>;
}

export function BlockView({
  block,
  loggedExercises,
}: {
  block: ViewBlock;
  loggedExercises?: ExercisesDone | null;
}) {
  switch (block.block_type) {
    case "text":
      return <TextBlock content={block.content as { html: string }} />;
    case "youtube":
      return <YoutubeBlock content={block.content as { video_id: string; title: string }} />;
    case "pdf":
      return (
        <PdfBlock content={block.content as { storage_path: string; filename: string; label: string }} />
      );
    case "image":
      return <ImageBlock content={block.content as { storage_path: string; alt: string }} />;
    case "cardio_zone2":
      return <CardioZoneBlock zone={2} />;
    case "cardio_zone3":
      return <CardioZoneBlock zone={3} />;
    case "agendar":
      // Solo lectura fuera del entrenamiento del día (historial/pilares): nota inerte.
      return <AgendarBlock />;
    case "exercise_list":
      if (loggedExercises !== undefined) {
        return (
          <ExerciseListLogged
            content={block.content as { exercises: ReadOnlyExercise[] }}
            loggedExercises={loggedExercises}
          />
        );
      }
      return <ExerciseListReadOnly content={block.content as { exercises: ReadOnlyExercise[] }} />;
    default:
      return null;
  }
}
