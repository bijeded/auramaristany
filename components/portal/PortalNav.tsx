"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Clock, MessageCircle, Sun, User } from "lucide-react";
import { graduatedNavItems } from "@/lib/middleware-utils";
import { TODAY_PATH } from "@/lib/content/today-screen";

const BASE_ITEMS = [
  { href: TODAY_PATH, label: "Hoy", icon: Sun },
  { href: "/portal/semana", label: "Semana", icon: CalendarDays },
  { href: "/portal/history", label: "Historial", icon: Clock },
  { href: "/portal/messages", label: "Mensajes", icon: MessageCircle },
  { href: "/portal/settings", label: "Perfil", icon: User },
] as const;

// L2c — a una cliente graduada las pestañas de entrenamiento le desaparecen:
// la ruta ya no es suya y dejarlas sería ofrecerle puertas que el middleware le
// cierra en la cara. La selección vive en `lib/middleware-utils`, junto a la
// lista de permitidos que aplica el propio middleware.

export function PortalNav({
  unreadMessages = 0,
  graduated = false,
}: {
  unreadMessages?: number;
  graduated?: boolean;
}) {
  const pathname = usePathname();

  const items = graduated ? graduatedNavItems(BASE_ITEMS) : BASE_ITEMS;

  return (
    <nav
      className="flex-shrink-0 flex items-center justify-around border-t bg-white"
      style={{
        borderColor: "var(--gris-linea)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {items.map(({ href, label, icon: Icon }) => {
        // La actividad y los pilares se abren desde Hoy y siguen siendo Hoy.
        const active =
          pathname === href || (href === TODAY_PATH && pathname.startsWith(`${TODAY_PATH}/`));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className="flex flex-col items-center gap-1 py-3 px-1 min-w-0 flex-1"
            style={{
              color: active ? "var(--lavanda)" : "var(--gris-suave)",
              textDecoration: "none",
            }}
          >
            <div style={{ position: "relative" }}>
              <Icon size={22} strokeWidth={active ? 2.2 : 1.8} />
              {href === "/portal/messages" && unreadMessages > 0 && (
                <span style={{ position: "absolute", top: -4, right: -8, minWidth: 16, height: 16, padding: "0 4px",
                  borderRadius: 999, background: "var(--lavanda)", color: "#fff", fontSize: 10, fontWeight: 700,
                  display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }}>
                  {unreadMessages > 9 ? "9+" : unreadMessages}
                </span>
              )}
            </div>
            <span
              className="font-body"
              style={{
                fontSize: 10.5,
                fontWeight: active ? 600 : 400,
                whiteSpace: "nowrap",
              }}
            >
              {label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
