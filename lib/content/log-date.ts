// A qué fecha pertenece un registro de entrenamiento.
import { addDays, type CalendarDay } from "@/lib/calendar-day";

/**
 * ¿Se puede guardar un formulario abierto en `logDate`? Hoy o ayer, para terminar una sesión que
 * cruza la medianoche; más atrás, una pestaña olvidada escribiría sobre un registro viejo.
 */
export function isAcceptedLogDate(logDate: string, today: CalendarDay): boolean {
  return logDate === today || logDate === addDays(today, -1);
}

/** `key` del formulario de Hoy: al cambiar el día, React monta un formulario nuevo en vez de reutilizar el estado. */
export function todayFormKey(
  content: { day: { id: string }; effectiveDate: string } | null
): string {
  return content ? `${content.day.id}:${content.effectiveDate}` : "sin-contenido";
}
