import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getHistoryList, getPerformanceData } from "@/lib/content/history";
import { ProgressView } from "@/components/portal/ProgressView";
import { weekdayLabel } from "@/lib/admin/date-helpers";
import { mexicoDay } from "@/lib/calendar-day";
import type { PhotoItem } from "@/components/portal/PhotosTab";
import { SIGNED_URL_TTL_SECONDS } from "@/lib/storage/signed-url";

export default async function HistoryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const [history, performance] = await Promise.all([
    getHistoryList(user.id),
    getPerformanceData(user.id),
  ]);

  // Fotos + signed URLs (bucket privado).
  const { data: rawPhotos } = await supabase
    .from("progress_photos")
    .select("id, storage_path, taken_at, caption")
    .eq("profile_id", user.id)
    .order("taken_at", { ascending: false });

  // rawPhotos typed by the SDK from progress_photos Row — no cast needed.
  const photoRows = rawPhotos ?? [];
  const photos: PhotoItem[] = [];
  for (const p of photoRows) {
    const { data: signed } = await supabase.storage
      .from("progress")
      .createSignedUrl(p.storage_path, SIGNED_URL_TTL_SECONDS);
    if (signed?.signedUrl) {
      photos.push({
        id: p.id,
        url: signed.signedUrl,
        photoDate: p.taken_at,
        caption: p.caption,
      });
    }
  }

  return <ProgressView performance={performance} history={history} photos={photos} dateLabel={weekdayLabel(mexicoDay(new Date()))} />;
}
