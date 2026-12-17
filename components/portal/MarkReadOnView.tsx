"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { markMessageRead } from "@/lib/portal/messageActions";

/** Marca el mensaje como leído al montar y refresca el badge de no leídos del layout. */
export function MarkReadOnView({ messageId }: { messageId: string }) {
  const router = useRouter();
  useEffect(() => {
    let active = true;
    markMessageRead(messageId).then(() => {
      if (active) router.refresh();
    });
    return () => {
      active = false;
    };
  }, [messageId, router]);
  return null;
}
