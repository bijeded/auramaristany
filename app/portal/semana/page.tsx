import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWeekCalendar } from "@/lib/content/queries";
import { hasPillarsAccess } from "@/lib/content/pillars";
import { ACTIVITY_PATH, TODAY_PATH } from "@/lib/content/today-screen";
import { WeekView } from "@/components/portal/WeekView";
import { weekdayLabel } from "@/lib/admin/date-helpers";
import { mexicoDay } from "@/lib/calendar-day";

export default async function PortalSemanaPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const [week, hasPillars] = await Promise.all([
    getWeekCalendar(user.id),
    hasPillarsAccess(user.id),
  ]);

  return (
    <WeekView
      rows={week?.rows ?? null}
      note={week?.note ?? null}
      activityHref={hasPillars ? ACTIVITY_PATH : TODAY_PATH}
      dateLabel={weekdayLabel(mexicoDay(new Date()))}
    />
  );
}
