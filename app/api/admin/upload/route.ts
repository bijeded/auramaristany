import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { createServiceClient } from "@/lib/supabase/service";
import { logAndGeneric } from "@/lib/admin/errors";

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const form = await req.formData();
  const file = form.get("file");
  const bucketPrefix = form.get("bucket"); // "pdfs" | "images"
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Archivo faltante" }, { status: 400 });
  }
  const prefix = bucketPrefix === "images" ? "images" : "pdfs";
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${prefix}/${Date.now()}-${safeName}`;

  const admin = createServiceClient();
  const { error } = await admin.storage.from("content").upload(path, file, {
    contentType: file.type || undefined,
    upsert: false,
  });
  if (error) return NextResponse.json({ error: logAndGeneric("upload", error) }, { status: 500 });

  return NextResponse.json({ storage_path: path, filename: file.name });
}
