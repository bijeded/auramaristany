import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { TODAY_PATH } from "@/lib/content/today-screen";

/** Un enlace y no el historial del navegador: también sirve si entró por un enlace directo. */
export function BackToToday() {
  return (
    <Link
      href={TODAY_PATH}
      className="inline-flex items-center gap-1 font-body mb-2 pr-3"
      style={{ minHeight: 44, fontSize: 14, color: "var(--gris-texto)" }}
    >
      <ChevronLeft size={18} />
      Volver a Hoy
    </Link>
  );
}
