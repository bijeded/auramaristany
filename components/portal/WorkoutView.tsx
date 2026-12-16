"use client";

import { Clock, Dumbbell, CheckCircle2, Loader2 } from "lucide-react";
import type { TodayContent, DayBlock } from "@/lib/content/queries";
import { TextBlock } from "./blocks/TextBlock";
import { YoutubeBlock } from "./blocks/YoutubeBlock";
import { PdfBlock } from "./blocks/PdfBlock";
import { ImageBlock } from "./blocks/ImageBlock";
import { ExerciseListBlock } from "./blocks/ExerciseListBlock";
import { CardioZoneBlock } from "./blocks/CardioZoneBlock";
import { AgendarBlock, type AgendarBookingState } from "./blocks/AgendarBlock";
import { BackToToday } from "./BackToToday";
import { PortalHeader } from "./PortalHeader";
import { ProgramBanner } from "./ProgramBanner";
import { useProgressForm } from "@/hooks/useProgressForm";
import type { ExerciseSeriesEntry, SaveStatus, WeightUnit } from "@/hooks/useProgressForm";

const DAY_LABELS: Record<string, string> = {
  lunes: "Lunes",
  martes: "Martes",
  miercoles: "Miércoles",
  jueves: "Jueves",
  viernes: "Viernes",
  sabado: "Sábado",
  domingo: "Domingo",
};

function DayHeader({
  title,
  workoutFocus,
  durationMinutes,
  dayOfWeek,
}: {
  title: string;
  workoutFocus: string | null;
  durationMinutes: number | null;
  dayOfWeek: string;
}) {
  return (
    <div className="mb-5">
      <p
        className="font-body mb-2"
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: "var(--gris-texto)",
          letterSpacing: "0.6px",
          textTransform: "uppercase",
        }}
      >
        Hoy · {DAY_LABELS[dayOfWeek] ?? dayOfWeek}
      </p>
      <h1
        className="font-head mb-3"
        style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.2 }}
      >
        {title}
      </h1>
      <div className="flex gap-2 flex-wrap">
        {workoutFocus && (
          <span
            className="flex items-center gap-1.5 font-body rounded-full px-3 py-1"
            style={{
              fontSize: 12.5,
              fontWeight: 600,
              background: "var(--lavanda-tint)",
              color: "var(--lavanda-dark)",
            }}
          >
            <Dumbbell size={13} />
            {workoutFocus}
          </span>
        )}
        {durationMinutes && (
          <span
            className="flex items-center gap-1.5 font-body rounded-full px-3 py-1"
            style={{
              fontSize: 12.5,
              background: "var(--gris-claro)",
              color: "var(--gris-texto)",
            }}
          >
            <Clock size={13} />
            {durationMinutes} minutos
          </span>
        )}
      </div>
    </div>
  );
}

function SaveStatusBar({ status, onOpenToday }: { status: SaveStatus; onOpenToday: () => void }) {
  if (status === "idle") return null;

  if (status === "stale") {
    return (
      <div className="rounded-xl p-4 text-center" style={{ background: "var(--gris-claro)" }}>
        <p role="status" className="font-body mb-3" style={{ fontSize: 14, color: "var(--negro)" }}>
          Este entrenamiento es de otro día y tu cambio no se guardó.
        </p>
        <button
          type="button"
          onClick={onOpenToday}
          className="font-body w-full rounded-xl"
          style={{
            minHeight: 48,
            fontSize: 15,
            fontWeight: 600,
            background: "var(--negro)",
            color: "var(--blanco)",
          }}
        >
          Ver el de hoy
        </button>
      </div>
    );
  }

  return (
    <div
      className="flex items-center justify-center gap-2 py-2 font-body"
      style={{ fontSize: 12, color: status === "error" ? "#e05c5c" : "var(--gris-texto)" }}
    >
      {status === "saving" && (
        <>
          <Loader2 size={13} className="animate-spin" />
          Guardando...
        </>
      )}
      {status === "saved" && (
        <>
          <CheckCircle2 size={13} color="#4caf7d" />
          <span style={{ color: "#3a8c60" }}>Guardado</span>
        </>
      )}
      {status === "error" && "Error al guardar. Revisa tu conexión."}
    </div>
  );
}

function BlockRenderer({
  block,
  formState,
  weightUnits,
  booking,
  onUpdateCompleted,
  onUpdateSeries,
  onSetWeightUnit,
}: {
  block: DayBlock;
  booking: AgendarBookingState;
  formState: ReturnType<typeof useProgressForm>["exercises"];
  weightUnits: Record<string, WeightUnit>;
  onUpdateCompleted: (exerciseId: string, completed: boolean) => void;
  onUpdateSeries: (exerciseId: string, index: number, field: keyof ExerciseSeriesEntry, value: string) => void;
  onSetWeightUnit: (exerciseId: string, unit: WeightUnit) => void;
}) {
  switch (block.block_type) {
    case "text":
      return <TextBlock content={block.content as { html: string }} />;
    case "youtube":
      return (
        <YoutubeBlock
          content={block.content as { video_id: string; title: string }}
        />
      );
    case "pdf":
      return (
        <PdfBlock
          content={
            block.content as {
              storage_path: string;
              filename: string;
              label: string;
            }
          }
        />
      );
    case "image":
      return (
        <ImageBlock
          content={block.content as { storage_path: string; alt: string }}
        />
      );
    case "exercise_list":
      return (
        <ExerciseListBlock
          content={
            block.content as {
              exercises: Parameters<typeof ExerciseListBlock>[0]["content"]["exercises"];
            }
          }
          formState={formState}
          weightUnits={weightUnits}
          onUpdateCompleted={onUpdateCompleted}
          onUpdateSeries={onUpdateSeries}
          onSetWeightUnit={onSetWeightUnit}
        />
      );
    case "cardio_zone2":
      return <CardioZoneBlock zone={2} />;
    case "cardio_zone3":
      return <CardioZoneBlock zone={3} />;
    case "agendar":
      return <AgendarBlock booking={booking} />;
    default:
      return null;
  }
}

/** El entrenamiento del día y su registro: en Hoy (Strong & Fit) o en su propia página. */
export function WorkoutView({
  content,
  dateLabel,
  booking = { hasFutureCall: false, nextCallDate: null },
  backToToday = false,
}: {
  content: TodayContent;
  /** D12 — la fecha real de hoy, calculada en el servidor; ver `weekdayLabel`. */
  dateLabel: string;
  booking?: AgendarBookingState;
  /** En su propia página: el enlace a Hoy en lugar del banner, que se queda en Hoy. */
  backToToday?: boolean;
}) {
  const exerciseDefs = content.blocks
    .filter((b) => b.block_type === "exercise_list")
    .flatMap((b) =>
      (b.content as { exercises: { id: string; sets: number }[] }).exercises
    )
    .map(({ id, sets }) => ({ id, sets }));

  const { exercises, generalNotes, saveStatus, weightUnits, updateCompleted, updateSeries, updateGeneralNotes, setWeightUnit, openToday } =
    useProgressForm({
      dayId: content.day.id,
      logDate: content.effectiveDate,
      subscriptionId: content.subscriptionId,
      existingLog: content.existingLog,
      exercises: exerciseDefs,
    });

  return (
    <div style={{ background: "var(--blanco)" }}>
      {/* Sticky top bar — always visible */}
      <PortalHeader dateLabel={dateLabel} />

      {/* Scrollable content */}
      <div className="px-4 pt-4 pb-8">
        {backToToday ? <BackToToday /> : <ProgramBanner month={content} />}

        <DayHeader
          title={content.day.title}
          workoutFocus={content.day.workout_focus}
          durationMinutes={content.day.duration_minutes}
          dayOfWeek={content.currentDayKey.day_of_week}
        />

        {content.blocks.map((block) => (
          <BlockRenderer
            key={block.id}
            block={block}
            formState={exercises}
            weightUnits={weightUnits}
            booking={booking}
            onUpdateCompleted={updateCompleted}
            onUpdateSeries={updateSeries}
            onSetWeightUnit={setWeightUnit}
          />
        ))}

        <div className="mb-4">
          <label
            className="block font-body mb-2"
            style={{ fontSize: 13, fontWeight: 600, color: "var(--negro)" }}
          >
            Mis notas de hoy{" "}
            <span style={{ fontWeight: 400, color: "var(--gris-texto)" }}>
              (opcional)
            </span>
          </label>
          <textarea
            value={generalNotes}
            onChange={(e) => updateGeneralNotes(e.target.value)}
            placeholder="¿Cómo te sentiste? ¿Algo que quieras recordar?"
            rows={3}
            className="w-full font-body rounded-xl resize-none"
            style={{
              padding: "12px 14px",
              background: "var(--gris-claro)",
              border: "1.5px solid transparent",
              fontSize: 14,
              outline: "none",
              color: "var(--negro)",
            }}
            onFocus={(e) => (e.target.style.borderColor = "var(--lavanda)")}
            onBlur={(e) => (e.target.style.borderColor = "transparent")}
          />
        </div>

        <SaveStatusBar status={saveStatus} onOpenToday={openToday} />
      </div>
    </div>
  );
}
