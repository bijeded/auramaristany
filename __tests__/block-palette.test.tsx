import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/admin/dayActions", () => ({ saveDay: vi.fn(), saveBlocks: vi.fn() }));
vi.mock("@/lib/admin/pillarActions", () => ({ savePillar: vi.fn(), savePillarBlocks: vi.fn() }));

import { DayEditorForm } from "@/components/admin/DayEditorForm";
import { PillarEditorForm } from "@/components/admin/PillarEditorForm";

afterEach(cleanup);

const offered = (name: string) => screen.queryByRole("button", { name }) !== null;

describe("bloques que ofrece el editor", () => {
  it("un pilar no ofrece «Agendar llamada»: la base no lo admite ahí", () => {
    render(
      <PillarEditorForm seriesId="s" programId="p" pillarKey="respiraciones" pillarName="Respiraciones"
        pillar={{ id: "p1", title: "Título", published: false, blocks: [] }} />
    );
    expect(offered("Agendar llamada")).toBe(false);
    expect(offered("Texto")).toBe(true);
    expect(offered("Calculadora Cardio Zona 3")).toBe(true);
  });

  it("un día sí lo ofrece", () => {
    render(<DayEditorForm day={null} seriesId="s" programId="p" weekNumber={1} dayOfWeek="lunes" />);
    expect(offered("Agendar llamada")).toBe(true);
  });
});
