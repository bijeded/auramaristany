import { useState } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

// Sin red, o tras un despliegue que cambió los archivos con la página abierta.
vi.mock("@/components/admin/blocks/TextBlockEditor", () => { throw new Error("Failed to load chunk"); });
vi.mock("@/components/admin/RevenueBars", () => { throw new Error("Failed to load chunk"); });
vi.mock("@/components/portal/PerformanceLineChart", () => { throw new Error("Failed to load chunk"); });

import { PerformanceChart } from "@/components/portal/PerformanceChart";
import { RevenueBarChart } from "@/components/admin/RevenueBarChart";
import { BlockListEditor, type EditorBlock } from "@/components/admin/BlockListEditor";

afterEach(cleanup);

describe("si no se descarga una parte, el resto de la página sigue", () => {
  it("editor de texto: el formulario conserva lo escrito y pide guardar antes de recargar", async () => {
    const Form = () => {
      const [blocks, setBlocks] = useState<EditorBlock[]>([{ key: "t", block_type: "text", content: { html: "<p>x</p>" } }]);
      return <><input aria-label="Título" defaultValue="Sin guardar" /><BlockListEditor blocks={blocks} setBlocks={setBlocks} /></>;
    };
    render(<Form />);

    expect(await screen.findByText("No se pudo cargar el editor de texto. Guarda tus cambios y recarga la página.")).toBeInTheDocument();
    expect(screen.getByLabelText("Título")).toHaveValue("Sin guardar");
  });

  it("gráficas: un aviso en su lugar", async () => {
    render(
      <>
        <PerformanceChart metric="weight_kg" points={[1, 2].map((d) => ({ date: `2026-12-0${d}`, values: { weight_kg: d } }))} />
        <RevenueBarChart data={[{ label: "dic", total: 5 }] as Parameters<typeof RevenueBarChart>[0]["data"]} />
      </>
    );
    expect(await screen.findAllByText("No se pudo cargar la gráfica. Recarga la página.")).toHaveLength(2);
  });
});
