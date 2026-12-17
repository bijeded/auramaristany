import type { ExerciseFormState, WeightUnit } from "./useProgressForm";

interface FormEntries {
  exercises: Record<string, ExerciseFormState>;
  generalNotes: string;
  weightUnits: Record<string, WeightUnit>;
}

/** Lo último que un formulario mandó guardar, tal como se veía. */
export interface SentForm extends FormEntries {
  /** `updated_at` del registro al confirmarse el guardado; `null` mientras no. */
  savedAt: string | null;
  /** La última versión del registro que conocía al mandarse; `null` si no había. */
  basedOn: string | null;
}

/**
 * En la memoria de la pestaña. La página puede llegar renderizada antes de que terminara el último
 * guardado: sin esto se reabría en blanco y lo siguiente pisaba lo guardado.
 */
export const sentForms = new Map<string, SentForm>();

// Lleva la suscripción: dos clientes del mismo programa comparten `dayId`.
export const sentFormId = (form: { subscriptionId: string; dayId: string; logDate: string }) =>
  `${form.subscriptionId}:${form.dayId}:${form.logDate}`;

function latest(a: string | null, b: string | null): string | null {
  if (a === null || b === null) return a ?? b;
  return Date.parse(a) >= Date.parse(b) ? a : b;
}

/** @param openedOn versión del registro con la que se abrió el formulario */
export function recordSent(id: string, entries: FormEntries, openedOn: string | null): SentForm {
  const previous = sentForms.get(id);
  const known = previous ? (previous.savedAt ?? previous.basedOn) : null;
  const sent: SentForm = { ...entries, savedAt: null, basedOn: latest(known, openedOn) };
  sentForms.set(id, sent);
  return sent;
}

export function confirmSent(id: string, sent: SentForm, savedAt: string): void {
  sent.savedAt = savedAt;
  // Si mientras tanto salió otro guardado, ese registro ya no es ajeno para él.
  const last = sentForms.get(id);
  if (last && last !== sent && last.savedAt === null) last.basedOn = latest(last.basedOn, savedAt);
}

/**
 * Lo enviado, si el registro del servidor aún no lo incluye; si no, `null`. Sin confirmar, sólo vale
 * mientras el registro siga siendo el que conocía.
 */
export function newerThanLog(id: string, log: { updated_at: string } | null): SentForm | null {
  const sent = sentForms.get(id);
  if (!sent || !log) return sent ?? null;
  const logTime = Date.parse(log.updated_at);
  if (sent.savedAt !== null) return logTime >= Date.parse(sent.savedAt) ? null : sent;
  return sent.basedOn === null || logTime > Date.parse(sent.basedOn) ? null : sent;
}
