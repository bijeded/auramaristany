import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { canDeleteClient, type SubStatus } from "@/lib/admin/clients-helpers";
import { logAndGeneric } from "@/lib/admin/errors";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ clientId: string }> }
) {
  const { clientId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const admin = createServiceClient();

  // Bloquea si hay una suscripción viva. Service client: un borrado irreversible no depende de RLS.
  const { data: rawSubs } = await admin
    .from("subscriptions")
    .select("status")
    .eq("profile_id", clientId);
  const subs: { status: SubStatus }[] = rawSubs ?? [];
  const guard = canDeleteClient(subs);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.reason }, { status: 409 });
  }

  // Los objetos de Storage no cascadean con la FK.
  const { data: rawPhotos } = await admin
    .from("progress_photos")
    .select("storage_path")
    .eq("profile_id", clientId);
  const paths = (rawPhotos ?? []).map((p) => p.storage_path);
  if (paths.length > 0) {
    await admin.storage.from("progress").remove(paths);
  }

  // Borrar el auth.user cascadea a profiles y al resto (migración 007).
  const { error } = await admin.auth.admin.deleteUser(clientId);
  if (error) {
    return NextResponse.json({ error: logAndGeneric("deleteClient", error) }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
