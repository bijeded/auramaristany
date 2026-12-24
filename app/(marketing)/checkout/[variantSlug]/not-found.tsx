import { StatusMessage } from "@/components/status/StatusMessage";
import { Button } from "@/components/ui/button";
import { AURA_SITE_URL } from "@/lib/site";

/** Igual para un programa que no existe y uno cerrado: no se dice cuál de los dos es. */
export default function CheckoutNotFound() {
  return (
    <StatusMessage
      title="Este programa no está disponible"
      text="Puedes elegir otro en el sitio de Aura."
      fullScreen
    >
      <Button asChild className="w-full h-12" style={{ background: "var(--lavanda)", color: "#fff" }}>
        <a href={AURA_SITE_URL}>Ver los programas</a>
      </Button>
    </StatusMessage>
  );
}
