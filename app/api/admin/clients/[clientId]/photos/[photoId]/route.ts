import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { createServiceClient } from "@/lib/supabase/service";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ clientId: string; photoId: string }> }
) {
  const { clientId, photoId } = await params;
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createServiceClient();
  const { data: rawPhoto } = await admin
    .from("progress_photos")
    .select("storage_path")
    .eq("id", photoId)
    .eq("profile_id", clientId)
    .maybeSingle();
  const photo = rawPhoto;
  if (!photo) return NextResponse.json({ error: "No encontrada" }, { status: 404 });

  await admin.storage.from("progress").remove([photo.storage_path]);
  await admin.from("progress_photos").delete().eq("id", photoId);

  return NextResponse.json({ ok: true });
}
