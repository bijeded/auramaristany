import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getContentMonth, getTodayContent } from "@/lib/content/queries";
import { getCurrentMonthPillars } from "@/lib/content/pillars";
import { resolveTodayScreen } from "@/lib/content/today-screen";
import { todayFormKey } from "@/lib/content/log-date";
import { getBookingState } from "@/lib/content/booking-queries";
import { TodayView } from "@/components/portal/TodayView";
import { WorkoutView } from "@/components/portal/WorkoutView";
import { weekdayLabel } from "@/lib/admin/date-helpers";
import { mexicoDay } from "@/lib/calendar-day";

export default async function PortalTodayPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const [month, content, pillars] = await Promise.all([
    getContentMonth(user.id),
    getTodayContent(user.id),
    getCurrentMonthPillars(user.id),
  ]);
  // D12 — el encabezado sigue el reloj real; el contenido del día sigue su
  // propia fecha (que en dev puede ser DEV_DATE).
  const dateLabel = weekdayLabel(mexicoDay(new Date()));

  if (!month) return <TodayView month={null} buttons={[]} dateLabel={dateLabel} />;

  const screen = resolveTodayScreen({ programSlug: month.programSlug, content, pillars });
  if (screen.kind === "workout") {
    return (
      <WorkoutView
        key={todayFormKey(screen.content)}
        content={screen.content}
        booking={await getBookingState(user.id)}
        dateLabel={dateLabel}
      />
    );
  }
  return (
    <TodayView
      month={month}
      buttons={screen.kind === "buttons" ? screen.buttons : []}
      dateLabel={dateLabel}
    />
  );
}
