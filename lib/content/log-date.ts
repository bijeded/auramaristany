// A qué fecha pertenece un registro de entrenamiento. Funciones puras, sobre
// fechas de calendario "YYYY-MM-DD".
import { addDays, type CalendarDay } from "@/lib/calendar-day";

/**
 * ¿Se puede guardar todavía un formulario abierto en `logDate`?
 *
 * Sí, si es hoy o el día anterior. El día anterior deja TERMINAR una sesión que
 * cruza la medianoche. Más atrás no: una pestaña olvidada desde el lunes y usada
 * el jueves escribiría el entrenamiento del jueves sobre el registro del lunes.
 */
export function isAcceptedLogDate(logDate: string, today: CalendarDay): boolean {
  return logDate === today || logDate === addDays(today, -1);
}

/**
 * `key` del formulario de Hoy. Al cambiar el día o la fecha, React monta un
 * formulario nuevo en vez de reutilizar el estado: sin esto, lo escrito el lunes
 * se guardaba dentro del registro del martes.
 */
export function todayFormKey(
  content: { day: { id: string }; effectiveDate: string } | null
): string {
  return content ? `${content.day.id}:${content.effectiveDate}` : "sin-contenido";
}
