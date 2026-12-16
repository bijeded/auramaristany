import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentMonthPillars } from "@/lib/content/pillars";
import { activePillars, TODAY_PATH } from "@/lib/content/today-screen";
import { PillarView } from "@/components/portal/PillarView";
import { weekdayLabel } from "@/lib/admin/date-helpers";
import { mexicoDay } from "@/lib/calendar-day";

export default async function PillarPage({
  params,
}: {
  params: Promise<{ pillarKey: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  // Por clave y contra SU mes: un enlace guardado nunca abre el pilar de otro
  // mes ni de otro programa.
  const { pillarKey } = await params;
  const pillars = activePillars(await getCurrentMonthPillars(user.id));
  const pillar = pillars.find((p) => p.pillar_key === pillarKey);
  if (!pillar) redirect(TODAY_PATH);

  return <PillarView pillar={pillar} dateLabel={weekdayLabel(mexicoDay(new Date()))} />;
}
