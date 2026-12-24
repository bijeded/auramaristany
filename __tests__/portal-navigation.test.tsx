import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

const { pathname } = vi.hoisted(() => ({ pathname: { current: "/portal/today" } }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

import { PortalNav } from "@/components/portal/PortalNav";
import { WeekView } from "@/components/portal/WeekView";
import type { WeekCalendarRow } from "@/lib/content/queries";

afterEach(cleanup);

describe("PortalNav", () => {
  const current = () =>
    screen.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.textContent);

  it("las cinco pestañas, en orden", () => {
    render(<PortalNav />);
    expect(screen.getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Hoy", "Semana", "Historial", "Mensajes", "Perfil",
    ]);
  });

  it.each([
    ["/portal/today", ["Hoy"]],
    ["/portal/today/actividad", ["Hoy"]],
    ["/portal/today/pilares/alimentacion", ["Hoy"]],
    ["/portal/semana", ["Semana"]],
    ["/portal/history/123", []],
  ])("en %s la pestaña actual es %j", (path, expected) => {
    pathname.current = path;
    render(<PortalNav />);
    expect(current()).toEqual(expected);
  });
});

describe("WeekView", () => {
  const row = (title: string | null, isToday: boolean): WeekCalendarRow => ({
    date: isToday ? "2026-12-16" : "2026-12-17", day_of_week: "miercoles", isToday, title,
    day_type: null, workout_focus: null,
  });
  const view = (todayTitle: string | null, activityHref: string) =>
    render(<WeekView rows={[row(todayTitle, true), row(null, false)]} note={null} activityHref={activityHref} dateLabel="Hoy" />);
  const onlyLink = () => screen.getByRole("link").getAttribute("href");

  it("CuarentaMás: la fila de hoy abre la actividad", () => {
    view("Pierna", "/portal/today/actividad");
    expect(onlyLink()).toBe("/portal/today/actividad");
  });

  it("Strong & Fit: la fila de hoy abre Hoy", () => {
    view("Pierna", "/portal/today");
    expect(onlyLink()).toBe("/portal/today");
  });

  it("sin contenido hoy: abre Hoy y dice «Sin actividades», nunca «Descanso»", () => {
    view(null, "/portal/today/actividad");
    expect(onlyLink()).toBe("/portal/today");
    expect(screen.getAllByText("Sin actividades")).toHaveLength(2);
    expect(screen.queryByText(/descanso/i)).toBeNull();
  });

  it("un descanso escrito como contenido conserva su título", () => {
    view("Descanso Activo", "/portal/today/actividad");
    expect(screen.getByText("Descanso Activo")).toBeInTheDocument();
  });

  const NOTE = "Tu próxima semana se activa con tu renovación.";
  const withNote = (rows: WeekCalendarRow[] | null, note: string | null) =>
    render(<WeekView rows={rows} note={note} activityHref="/portal/today" dateLabel="Hoy" />);

  it("la nota se lee como texto, no como enlace", () => {
    withNote([row("Pierna", true)], NOTE);
    expect(screen.getByText(NOTE).closest("a, button")).toBeNull();
  });

  it("sin nota, el único párrafo es el subtítulo", () => {
    const { container } = withNote([row("Pierna", true)], null);
    expect([...container.querySelectorAll("p")].map((p) => p.textContent)).toEqual([
      expect.stringMatching(/^Recuerda revisar/),
    ]);
  });

  it("sin mes publicado, sólo el aviso de la nueva serie", () => {
    withNote(null, NOTE);
    expect(screen.getByText(/Tu nueva serie se activa/)).toBeInTheDocument();
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});
