import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { SIGNED_URL_TTL_SECONDS } from "./signed-url";

export interface PhotoRow {
  id: string;
  storage_path: string;
  taken_at: string;
  caption: string | null;
}

export interface SignedPhoto {
  id: string;
  url: string;
  photoDate: string;
  caption: string | null;
  /** Cuándo vence el enlace, en milisegundos. */
  expiresAt: number;
}

/**
 * Firma las fotos de progreso en una sola llamada. Quien llama decide el cliente, y con él el permiso:
 * RLS en el portal; service-role en el admin, sólo tras `requireAdmin()`. La que no se firma queda fuera.
 */
export async function signPhotoUrls(
  client: Pick<Awaited<ReturnType<typeof createClient>>, "storage">,
  rows: PhotoRow[]
): Promise<SignedPhoto[]> {
  if (rows.length === 0) return [];

  const expiresAt = Date.now() + SIGNED_URL_TTL_SECONDS * 1000;
  const { data, error } = await client.storage
    .from("progress")
    .createSignedUrls(rows.map((r) => r.storage_path), SIGNED_URL_TTL_SECONDS);
  if (error) {
    console.error("[signPhotoUrls]", error);
    return [];
  }

  const urlByPath = new Map(data.map((d) => [d.path, d.signedUrl]));
  return rows.flatMap((r) => {
    const url = urlByPath.get(r.storage_path);
    return url ? [{ id: r.id, url, photoDate: r.taken_at, caption: r.caption, expiresAt }] : [];
  });
}
