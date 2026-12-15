// A qué fecha pertenece un registro de entrenamiento. Funciones puras, sobre
// fechas de calendario "YYYY-MM-DD".

const DAY_MS = 86_400_000;

/**
 * ¿Se puede guardar todavía un formulario abierto en `logDate`?
 *
 * Sí, si es hoy o el día anterior. El día anterior deja TERMINAR una sesión que
 * cruza el cambio de día (las 18:00 en México mientras el día sea UTC, D37). Más
 * atrás no: una pestaña olvidada desde el lunes y usada el jueves escribiría el
 * entrenamiento del jueves sobre el registro del lunes.
 */
export function isAcceptedLogDate(logDate: string, today: string): boolean {
  if (logDate === today) return true;
  const previous = new Date(Date.parse(`${today}T00:00:00Z`) - DAY_MS);
  return logDate === previous.toISOString().split("T")[0];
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
