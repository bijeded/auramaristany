import type { ExerciseFormState, WeightUnit } from "./useProgressForm";

/** Lo último que un formulario mandó guardar, tal como se veía. */
export interface SentForm {
  exercises: Record<string, ExerciseFormState>;
  generalNotes: string;
  weightUnits: Record<string, WeightUnit>;
  /** `updated_at` del registro al confirmarse el guardado; `null` mientras no. */
  savedAt: string | null;
}

/**
 * Vive en la memoria de la pestaña y sólo se escribe en el navegador. Existe
 * porque la página puede llegar renderizada ANTES de que terminara el último
 * guardado: sin esto, reabrir el entrenamiento lo enseñaba en blanco y lo
 * siguiente que escribiera la cliente pisaba lo que ya había guardado.
 */
export const sentForms = new Map<string, SentForm>();

// Lleva la suscripción: dos clientes del mismo programa comparten `dayId`.
export const sentFormId = (form: { subscriptionId: string; dayId: string; logDate: string }) =>
  `${form.subscriptionId}:${form.dayId}:${form.logDate}`;

/** Lo enviado, si el registro del servidor todavía no lo incluye. Si no, `null`. */
export function newerThanLog(id: string, log: { updated_at: string } | null): SentForm | null {
  const sent = sentForms.get(id);
  if (!sent) return null;
  const logIncludesIt =
    sent.savedAt !== null && log !== null && Date.parse(log.updated_at) >= Date.parse(sent.savedAt);
  return logIncludesIt ? null : sent;
}
