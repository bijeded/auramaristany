import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getHistoryList, getPerformanceData } from "@/lib/content/history";
import { ProgressView } from "@/components/portal/ProgressView";
import { weekdayLabel } from "@/lib/admin/date-helpers";
import { mexicoDay } from "@/lib/calendar-day";
import { signPhotoUrls } from "@/lib/storage/sign-photo-urls";

export default async function HistoryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const [history, performance, photos] = await Promise.all([
    getHistoryList(user.id),
    getPerformanceData(user.id),
    // Fotos + signed URLs (bucket privado).
    supabase
      .from("progress_photos")
      .select("id, storage_path, taken_at, caption")
      .eq("profile_id", user.id)
      .order("taken_at", { ascending: false })
      .then(({ data }) => signPhotoUrls(supabase, data ?? [])),
  ]);

  return <ProgressView performance={performance} history={history} photos={photos} dateLabel={weekdayLabel(mexicoDay(new Date()))} />;
}
