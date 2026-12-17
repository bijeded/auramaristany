import { createClient } from "@/lib/supabase/server";
import { getUnreadCount } from "@/lib/content/messages";
import { PortalNav } from "@/components/portal/PortalNav";
import { PaymentPendingBanner } from "@/components/portal/PaymentPendingBanner";
import {
  PORTAL_SHELL_STATES,
  derivePortalTier,
} from "@/lib/content/subscription-access";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const unreadMessages = user ? await getUnreadCount(user.id) : 0;
  // Una lectura para la cáscara: pago pendiente (banner) y nivel (pestañas).
  const { data: subRows, error: subsError } = user
    ? await supabase
        .from("subscriptions")
        .select("status")
        .eq("profile_id", user.id)
        .in("status", PORTAL_SHELL_STATES)
    : { data: null, error: null };

  const statuses = ((subRows ?? []) as { status: string }[]).map((s) => s.status);
  const pastDue = statuses.includes("past_due");
  // Si falla, barra normal: el proxy hace su propia lectura y es la frontera. La reducida le quitaría
  // "Hoy" a una cliente que paga.
  if (subsError) console.error("[portal/layout] no se pudo leer el nivel", subsError);
  const graduated = derivePortalTier(statuses) === "graduated";

  return (
    <div style={{ background: "#e8e0e0", minHeight: "100dvh" }}>
      <div
        className="flex flex-col mx-auto"
        style={{ height: "100dvh", maxWidth: 640, background: "var(--rosa-soft)", boxShadow: "0 0 40px rgba(0,0,0,0.12)" }}
      >
        {pastDue ? <PaymentPendingBanner /> : null}
        <main className="flex-1 overflow-y-auto">{children}</main>

        <PortalNav unreadMessages={unreadMessages} graduated={graduated} />
      </div>
    </div>
  );
}
