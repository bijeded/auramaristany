import { redirect } from "next/navigation";
import { TODAY_PATH } from "@/lib/content/today-screen";

// Los pilares se abren desde Hoy. Esta dirección pudo quedar guardada.
export default function PilaresPage() {
  redirect(TODAY_PATH);
}
