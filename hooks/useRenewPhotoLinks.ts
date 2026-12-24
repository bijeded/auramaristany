"use client";

import { useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { shouldRenewLinks } from "@/lib/storage/signed-url";

/** El `onError` de las fotos: con `loading="lazy"`, una puede pedirse cuando su enlace ya venció. */
export function useRenewPhotoLinks(photos: { expiresAt: number }[]): () => void {
  const router = useRouter();
  const renewedAt = useRef<number | null>(null);
  // Se firman todas juntas: vencen a la vez.
  const expiresAt = photos[0]?.expiresAt;

  return useCallback(() => {
    // Sin red, Next responde al refresh fallido navegando, y la página se pierde.
    if (!navigator.onLine) return;
    const now = Date.now();
    if (!shouldRenewLinks({ expiresAt, renewedAt: renewedAt.current }, now)) return;
    renewedAt.current = now;
    router.refresh();
  }, [expiresAt, router]);
}
