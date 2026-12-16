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

  const content = await getTodayContent(user.id);
  // Sin pilares, el entrenamiento vive en Hoy. Y si cambió el día y el nuevo no
  // tiene actividad, "Ver el de hoy" refresca esta página y acaba también en Hoy.
  if (!hasActivity(content) || !programHasPillars(content.programSlug)) redirect(TODAY_PATH);

  return (
    <WorkoutView
      key={todayFormKey(content)}
      content={content}
      booking={await getBookingState(user.id)}
      dateLabel={weekdayLabel(mexicoDay(new Date()))}
      backToToday
    />
  );
}
