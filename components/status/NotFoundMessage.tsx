import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "./StatusMessage";

export function NotFoundMessage({ fullScreen }: { fullScreen?: boolean }) {
  return (
    <StatusMessage
      title="No encontramos esta página"
      text="Puede que el enlace esté incompleto o que ya no esté disponible."
      fullScreen={fullScreen}
    >
      <Button asChild className="w-full h-12" style={{ background: "var(--lavanda)", color: "#fff" }}>
        {/* `/` manda a cada quien a su inicio. */}
        <Link href="/" prefetch={false}>Volver al inicio</Link>
      </Button>
    </StatusMessage>
  );
}
