import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const loaded = vi.hoisted(() => [] as string[]);

vi.mock("recharts", () => {
  loaded.push("recharts");
  return {};
});
vi.mock("@/components/admin/blocks/TextBlockEditor", () => {
  loaded.push("editor");
  return { TextBlockEditor: ({ content }: { content: { html?: string } }) => <p>editor: {content.html}</p> };
});

import { PerformanceChart } from "@/components/portal/PerformanceChart";
import { RevenueBarChart } from "@/components/admin/RevenueBarChart";
import { BlockListEditor, type EditorBlock } from "@/components/admin/BlockListEditor";

afterEach(cleanup);

describe("gráficas", () => {
  it("con un solo registro, el aviso sale sin descargar la gráfica", () => {
    render(<PerformanceChart metric="weight_kg" points={[{ date: "2026-12-01", values: { weight_kg: 10 } }]} />);
    expect(screen.getByText("Registra al menos 2 entrenamientos para ver tu progreso")).toBeInTheDocument();
    expect(loaded).not.toContain("recharts");
  });

  it("sin ingresos, el aviso sale sin descargar la gráfica", () => {
    render(<RevenueBarChart data={[{ label: "dic", total: 0 }] as Parameters<typeof RevenueBarChart>[0]["data"]} />);
    expect(screen.getByText("Aún no hay ingresos registrados")).toBeInTheDocument();
    expect(loaded).not.toContain("recharts");
  });
});

describe("editor de texto", () => {
  it("sin bloques de texto no se descarga", () => {
    render(<BlockListEditor blocks={[{ key: "a", block_type: "agendar", content: {} }]} setBlocks={vi.fn()} />);
    expect(loaded).not.toContain("editor");
  });

  it("antes de que aparezca, el texto guardado sigue en el formulario", async () => {
    const setBlocks = vi.fn();
    const blocks: EditorBlock[] = [{ key: "t", block_type: "text", content: { html: "<p>Guardado</p>" } }];
    render(<BlockListEditor blocks={blocks} setBlocks={setBlocks} />);

    expect(screen.queryByText(/^editor:/)).toBeNull();
    expect(blocks[0].content).toEqual({ html: "<p>Guardado</p>" });

    expect(await screen.findByText("editor: <p>Guardado</p>")).toBeInTheDocument();
    expect(setBlocks).not.toHaveBeenCalled();
  });
});

// Un import estático en estos archivos devolvería el peso a la primera carga sin que nada falle.
describe("los archivos de la primera carga no importan lo pesado", () => {
  it.each([
    ["components/auth/LogoutButton.tsx", "@/lib/supabase/client"],
    ["components/portal/PerformanceChart.tsx", "recharts"],
    ["components/admin/RevenueBarChart.tsx", "recharts"],
    ["components/admin/BlockListEditor.tsx", "./blocks/TextBlockEditor"],
  ])("%s", (file, heavy) => {
    const source = readFileSync(join(process.cwd(), file), "utf8").replace(/^import type .*$/gm, "");
    expect(source).not.toContain(`from "${heavy}"`);
  });
});
