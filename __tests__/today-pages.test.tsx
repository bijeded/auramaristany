import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  getContentMonth: vi.fn(),
  getTodayContent: vi.fn(),
  getCurrentMonthPillars: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`redirect:${url}`); },
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: mocks.getUser } }),
}));
vi.mock("@/lib/content/queries", () => ({
  getContentMonth: mocks.getContentMonth,
  getTodayContent: mocks.getTodayContent,
}));
vi.mock("@/lib/content/pillars", () => ({ getCurrentMonthPillars: mocks.getCurrentMonthPillars }));
vi.mock("@/lib/content/booking-queries", () => ({
  getBookingState: async () => ({ hasFutureCall: false, nextCallDate: null }),
}));

import PortalTodayPage from "@/app/portal/today/page";
import ActivityPage from "@/app/portal/today/actividad/page";
import PillarPage from "@/app/portal/today/pilares/[pillarKey]/page";
import PilaresPage from "@/app/portal/pilares/page";

const text = (id: string, html: string) => ({ id, block_type: "text", sort_order: 0, content: { html } });
const month = (programSlug: string) => ({
  seriesId: "s", today: "2026-12-16", currentDayKey: { week_number: 2, day_of_week: "miercoles" },
  progress: { text: "Mes 1 de 6", percent: 17 }, repeatLabel: null, programSlug, subscriptionId: "sub",
});
const day = (programSlug: string, blocks = [text("b", "<p>Calentamiento</p>")]) => ({
  ...month(programSlug), effectiveDate: "2026-12-16", existingLog: null, blocks,
  day: { id: "d", week_number: 2, day_of_week: "miercoles", workout_focus: null, title: "Pierna",
    description: null, day_type: "workout", duration_minutes: null },
});
const PILLARS = [
  { id: "p2", pillar_key: "respiraciones", title: "Respira", blocks: [text("r", "<p>Inhala</p>")] },
  { id: "p1", pillar_key: "alimentacion", title: "Come con calma",
    blocks: [text("a1", "<p>Primero</p>"), text("a2", "<p>Segundo</p>")] },
];

const given = (slug: string, content: unknown, pillars: unknown[] = []) => {
  mocks.getContentMonth.mockResolvedValue(month(slug));
  mocks.getTodayContent.mockResolvedValue(content);
  mocks.getCurrentMonthPillars.mockResolvedValue(pillars);
};
const pillarPage = (pillarKey: string) => PillarPage({ params: Promise.resolve({ pillarKey }) });

beforeEach(() => { mocks.getUser.mockResolvedValue({ data: { user: { id: "u1" } } }); });
afterEach(cleanup);

describe("/portal/today", () => {
  it("CuarentaMás: banner y un botón por cada cosa, sin el entrenamiento", async () => {
    given("cuarenta-mas", day("cuarenta-mas"), PILLARS);
    render(await PortalTodayPage());

    expect(screen.getByText("Tu progreso")).toBeInTheDocument();
    expect(screen.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Actividad física del día", "/portal/today/actividad"],
      ["Come con calma", "/portal/today/pilares/alimentacion"],
      ["Respira", "/portal/today/pilares/respiraciones"],
    ]);
    expect(screen.queryByText("Calentamiento")).toBeNull();
    expect(screen.queryByText("Sin actividades")).toBeNull();
  });

  it("Strong & Fit: el entrenamiento directo, sin botones", async () => {
    given("strong-fit", day("strong-fit"));
    render(await PortalTodayPage());

    expect(screen.getByText("Tu progreso")).toBeInTheDocument();
    expect(screen.getByText("Calentamiento")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it.each(["cuarenta-mas", "strong-fit"])("%s sin nada para hoy: el banner y «Sin actividades»", async (slug) => {
    given(slug, null);
    render(await PortalTodayPage());

    expect(screen.getByText("Tu progreso")).toBeInTheDocument();
    expect(screen.getByText("Sin actividades")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText(/descanso/i)).toBeNull();
  });

  it("sin mes de contenido no hay banner", async () => {
    given("cuarenta-mas", null);
    mocks.getContentMonth.mockResolvedValue(null);
    render(await PortalTodayPage());

    expect(screen.queryByText("Tu progreso")).toBeNull();
    expect(screen.getByText("Sin actividades")).toBeInTheDocument();
  });
});

describe("/portal/today/actividad", () => {
  it("enseña el entrenamiento con la vuelta a Hoy", async () => {
    given("cuarenta-mas", day("cuarenta-mas"));
    render(await ActivityPage());

    expect(screen.getByRole("heading", { name: "Pierna" })).toBeInTheDocument();
    expect(screen.getByText("Calentamiento")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver a Hoy" })).toHaveAttribute("href", "/portal/today");
  });

  it.each([
    ["no hay día", "cuarenta-mas", null],
    ["el día no tiene bloques", "cuarenta-mas", day("cuarenta-mas", [])],
    ["el programa no tiene pilares", "strong-fit", day("strong-fit")],
  ])("manda a Hoy si %s", async (_label, slug, content) => {
    given(slug, content);
    await expect(ActivityPage()).rejects.toThrow(/^redirect:\/portal\/today$/);
  });
});

describe("/portal/today/pilares/[pillarKey]", () => {
  it("enseña el título y todo el contenido en orden, sin nada que desplegar", async () => {
    given("cuarenta-mas", null, PILLARS);
    const { container } = render(await pillarPage("alimentacion"));

    expect(screen.getByRole("heading", { name: "Come con calma" })).toBeInTheDocument();
    expect(container.textContent).toMatch(/Primero.*Segundo/);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: "Volver a Hoy" })).toHaveAttribute("href", "/portal/today");
  });

  it.each([
    ["no es de su mes", "autoconocimiento", PILLARS],
    ["está vacío", "alimentacion", [{ ...PILLARS[1], blocks: [] }]],
  ])("manda a Hoy si el pilar %s", async (_label, key, pillars) => {
    given("cuarenta-mas", null, pillars);
    await expect(pillarPage(key)).rejects.toThrow(/^redirect:\/portal\/today$/);
  });
});

it("/portal/pilares lleva a Hoy", () => {
  expect(() => PilaresPage()).toThrow(/^redirect:\/portal\/today$/);
});

it.each([
  ["Hoy", () => PortalTodayPage()],
  ["actividad", () => ActivityPage()],
  ["pilar", () => pillarPage("alimentacion")],
])("%s sin sesión manda a entrar", async (_label, page) => {
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  await expect(page()).rejects.toThrow("redirect:/auth/login");
});
