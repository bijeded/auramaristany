import { z } from "zod";
import { MAX_WORK_SECONDS, MIN_WORK_SECONDS } from "./exercise-target";

export type ValidationResult = { ok: true } | { ok: false; error: string };

const DAY_TYPES = ["workout", "rest", "cardio"] as const;
const BLOCK_TYPES = ["text", "youtube", "pdf", "image", "cardio_zone2", "exercise_list", "agendar"] as const;

const daySchema = z.object({
  title: z.string().trim().min(1).max(200),
  weekNumber: z.number().int().min(1).max(4),
  dayType: z.enum(DAY_TYPES),
  durationMinutes: z.number().int().min(0).max(600).nullable(),
  workoutFocus: z.string().max(120).nullable(),
});

export function validateDayInput(input: unknown): ValidationResult {
  const r = daySchema.safeParse(input);
  return r.success ? { ok: true } : { ok: false, error: "Datos del día inválidos" };
}

const pillarSchema = z.object({
  title: z.string().trim().min(1).max(200),
});

export function validatePillarInput(input: { title: string }): ValidationResult {
  const r = pillarSchema.safeParse(input);
  return r.success ? { ok: true } : { ok: false, error: "Datos del pilar inválidos" };
}

const workSeconds = z.number().int().min(MIN_WORK_SECONDS).max(MAX_WORK_SECONDS);

/** A timed exercise (it has `work_seconds`) needs a usable number of seconds. */
function workSecondsError(content: Record<string, unknown>): string | null {
  const exercises = (content as { exercises?: { name?: unknown; work_seconds?: unknown }[] }).exercises;
  if (!Array.isArray(exercises)) return null;
  const i = exercises.findIndex((e) => e?.work_seconds != null && !workSeconds.safeParse(e.work_seconds).success);
  if (i < 0) return null;
  const { name } = exercises[i];
  const which = typeof name === "string" && name.trim() ? `de «${name.trim()}»` : `del ejercicio ${i + 1}`;
  return `Escribe los segundos de actividad ${which} (de ${MIN_WORK_SECONDS} a ${MAX_WORK_SECONDS}).`;
}

export function validateBlock(block: { block_type: string; content: Record<string, unknown> }): ValidationResult {
  if (!(BLOCK_TYPES as readonly string[]).includes(block.block_type)) {
    return { ok: false, error: "Tipo de bloque no permitido" };
  }
  if (block.block_type === "text") {
    const html = (block.content as { html?: unknown }).html;
    if (typeof html === "string" && html.length > 50000) {
      return { ok: false, error: "Contenido de texto demasiado largo" };
    }
  }
  if (block.block_type === "exercise_list") {
    const error = workSecondsError(block.content);
    if (error) return { ok: false, error };
  }
  return { ok: true };
}

/** The first refusal among the blocks, so a form can check before it writes anything. */
export function blocksError(blocks: { block_type: string; content: Record<string, unknown> }[]): string | null {
  for (const b of blocks) {
    const v = validateBlock(b);
    if (!v.ok) return v.error;
  }
  return null;
}

/** Shown when the request itself fails (no connection, server down). */
export const SAVE_FAILED = "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.";
