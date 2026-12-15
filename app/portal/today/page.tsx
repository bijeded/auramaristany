import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTodayContent } from "@/lib/content/queries";
import { todayFormKey } from "@/lib/content/log-date";
import { getBookingState } from "@/lib/content/booking-queries";
import { TodayView } from "@/components/portal/TodayView";
import { weekdayLabel } from "@/lib/admin/date-helpers";
import { mexicoDay } from "@/lib/calendar-day";

export default async function PortalTodayPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const content = await getTodayContent(user.id);
  // Estado de reserva para el bloque "agendar" (si el día lo incluye).
  const booking = await getBookingState(user.id);

  // D12 — el encabezado sigue el reloj real; el contenido del día sigue su
  // propia fecha (que en dev puede ser DEV_DATE).
  return (
    <TodayView
      key={todayFormKey(content)}
      content={content}
      booking={booking}
      dateLabel={weekdayLabel(mexicoDay(new Date()))}
    />
  );
}
