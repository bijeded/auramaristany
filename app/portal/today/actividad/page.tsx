import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTodayContent } from "@/lib/content/queries";
import { hasActivity, TODAY_PATH } from "@/lib/content/today-screen";
import { programHasPillars } from "@/lib/content/pillar-list";
import { todayFormKey } from "@/lib/content/log-date";
import { getBookingState } from "@/lib/content/booking-queries";
import { WorkoutView } from "@/components/portal/WorkoutView";
import { weekdayLabel } from "@/lib/admin/date-helpers";
import { mexicoDay } from "@/lib/calendar-day";

export default async function ActivityPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const [content, booking] = await Promise.all([
    getTodayContent(user.id),
    getBookingState(user.id),
  ]);
  // Sin pilares, el entrenamiento vive en Hoy; si el día cambió y no hay actividad, también.
  if (!hasActivity(content) || !programHasPillars(content.programSlug)) redirect(TODAY_PATH);

  return (
    <WorkoutView
      key={todayFormKey(content)}
      content={content}
      booking={booking}
      dateLabel={weekdayLabel(mexicoDay(new Date()))}
      backToToday
    />
  );
}
