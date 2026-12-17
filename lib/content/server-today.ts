import "server-only";
import { mexicoDay, type CalendarDay } from "@/lib/calendar-day";

/**
 * El momento actual del servidor, con la override de desarrollo `DEV_DATE` (anclada al mediodía para
 * no caer en el día anterior). Se ignora en producción, donde congelaría el día de toda la plataforma.
 * Un valor inválido cae al reloj real con aviso.
 */
export function serverNow(): Date {
  const devDate = process.env.DEV_DATE;
  const isProduction =
    process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";

  if (devDate && !isProduction) {
    const simulated = new Date(`${devDate}T12:00:00`);
    if (!Number.isNaN(simulated.getTime())) return simulated;
    console.warn("[serverNow] DEV_DATE inválida, se usa el reloj real:", devDate);
  }
  return new Date();
}

/** "Hoy" en la Ciudad de México (ADR 0007), con la misma override `DEV_DATE`. */
export function serverToday(): CalendarDay {
  return mexicoDay(serverNow());
}
