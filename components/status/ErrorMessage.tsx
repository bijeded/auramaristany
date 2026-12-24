"use client";

import { loadPage } from "@/lib/load-page";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "./StatusMessage";

/** Lo que Next le pasa a `error.tsx`. El `error` nunca se muestra (regla 6). */
export interface ErrorPageProps {
  error: unknown;
  retry: () => void;
}

export function ErrorMessage({ retry, fullScreen }: { retry: () => void; fullScreen?: boolean }) {
  return (
    <StatusMessage
      title="Algo salió mal"
      text="No pudimos cargar esta página. Intenta de nuevo en un momento."
      fullScreen={fullScreen}
    >
      <Button className="w-full h-12" style={{ background: "var(--lavanda)", color: "#fff" }} onClick={retry}>
        Intentar de nuevo
      </Button>
      {/* Carga completa, para no reutilizar nada de la página que falló. */}
      <Button variant="outline" className="w-full h-12" onClick={() => loadPage("/")}>
        Volver al inicio
      </Button>
    </StatusMessage>
  );
}
