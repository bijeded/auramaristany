import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getWeekCalendar } from "@/lib/content/queries";
import { WeekView } from "@/components/portal/WeekView";
import { weekdayLabel } from "@/lib/admin/date-helpers";
import { mexicoDay } from "@/lib/calendar-day";

export default async function PortalSemanaPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const rows = await getWeekCalendar(user.id);

  return <WeekView rows={rows} dateLabel={weekdayLabel(mexicoDay(new Date()))} />;
}
