import { NotFoundMessage } from "@/components/status/NotFoundMessage";

/** Cualquier dirección que no existe, también dentro del portal y del admin. */
export default function NotFound() {
  return <NotFoundMessage fullScreen />;
}
