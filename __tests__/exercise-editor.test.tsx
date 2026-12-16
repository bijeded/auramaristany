import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const { push, saveDay, saveBlocks, savePillar, savePillarBlocks } = vi.hoisted(() => ({
  push: vi.fn(), saveDay: vi.fn(), saveBlocks: vi.fn(), savePillar: vi.fn(), savePillarBlocks: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("@/lib/admin/dayActions", () => ({ saveDay, saveBlocks }));
vi.mock("@/lib/admin/pillarActions", () => ({ savePillar, savePillarBlocks }));
// Sólo interesa la lista de ejercicios: el editor de texto y las subidas no se usan aquí.
vi.mock("@/components/admin/BlockListEditor", () => ({ BlockListEditor: () => null }));

import { ExerciseListBlockEditor } from "@/components/admin/blocks/ExerciseListBlockEditor";
import { DayEditorForm } from "@/components/admin/DayEditorForm";
import { PillarEditorForm } from "@/components/admin/PillarEditorForm";
import type { DayWithBlocks } from "@/lib/admin/queries";

const alert = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  window.alert = alert;
  saveDay.mockResolvedValue({ dayId: "nuevo" });
  saveBlocks.mockResolvedValue({});
  savePillar.mockResolvedValue({ pillarId: "p1" });
  savePillarBlocks.mockResolvedValue({});
});
afterEach(cleanup);

describe("ExerciseListBlockEditor", () => {
  function Editor() {
    const [content, setContent] = useState<Parameters<typeof ExerciseListBlockEditor>[0]["content"]>({});
    return <ExerciseListBlockEditor content={content} onChange={setContent} />;
  }

  it("un ejercicio nuevo pide sólo los segundos; al contarlo, sólo las repeticiones", () => {
    render(<Editor />);
    fireEvent.click(screen.getByText("Agregar ejercicio"));

    expect((screen.getByLabelText("Actividad (seg)") as HTMLInputElement).value).toBe("45");
    expect(screen.queryByLabelText("Repeticiones")).toBeNull();

    fireEvent.change(screen.getByLabelText("Medida"), { target: { value: "reps" } });

    expect(screen.getByLabelText("Repeticiones")).toBeTruthy();
    expect(screen.queryByLabelText("Actividad (seg)")).toBeNull();
  });

  it("«Medida» lleva una altura fija: Safari ignora min-height en un select", () => {
    render(<Editor />);
    fireEvent.click(screen.getByText("Agregar ejercicio"));

    expect(screen.getByLabelText("Medida").style.height).toBe("44px");
    expect(screen.getByLabelText("Series").style.minHeight).toBe("44px");
  });
});

const block = (work_seconds: number) => ({
  id: "b1", block_type: "exercise_list", content: { exercises: [{ id: "e1", name: "Sentadilla", work_seconds }] },
});

const dayForm = (work_seconds: number, id?: string) => {
  // keep: sólo los campos que lee el formulario.
  const day = { id, title: "Lunes", published: true, blocks: [block(work_seconds)] } as unknown as DayWithBlocks;
  return <DayEditorForm day={day} seriesId="s" programId="p" weekNumber={1} dayOfWeek="lunes" />;
};
const pillarForm = (work_seconds: number) => (
  <PillarEditorForm seriesId="s" programId="p" pillarKey="nutricion" pillarName="Nutrición"
    pillar={{ id: "p1", title: "Título", published: true, blocks: [block(work_seconds)] }} />
);
const save = () => fireEvent.click(screen.getByRole("button", { name: "Guardar" }));

describe.each([
  ["día", dayForm, saveDay, saveBlocks],
  ["pilar", pillarForm, savePillar, savePillarBlocks],
])("guardar un %s", (_label, form, saveHead, saveBody) => {
  it("sin los segundos de un ejercicio: lo dice y no guarda nada", async () => {
    render(form(0));
    save();

    await waitFor(() => expect(alert).toHaveBeenCalledWith(expect.stringContaining("Sentadilla")));
    expect(saveHead).not.toHaveBeenCalled();
    expect(saveBody).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("si los bloques no se guardan, muestra el error y se queda", async () => {
    saveBody.mockResolvedValueOnce({ error: "falló" });
    render(form(45));
    save();

    await waitFor(() => expect(alert).toHaveBeenCalledWith(expect.stringContaining("falló")));
    expect(push).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Guardar" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("si se corta la conexión, avisa y se puede reintentar", async () => {
    saveBody.mockRejectedValueOnce(new Error("network"));
    render(form(45));
    save();
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(push).not.toHaveBeenCalled();

    save();

    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
  });
});

it("reintentar un día nuevo actualiza el que ya se creó", async () => {
  saveBlocks.mockResolvedValueOnce({ error: "falló" });
  render(dayForm(45));
  save();
  await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));

  save();

  await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
  expect(saveDay.mock.calls.map(([d]) => d.id)).toEqual([undefined, "nuevo"]);
});
