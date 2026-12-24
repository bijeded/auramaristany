import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const { cloneDay, cloneWeek, refresh } = vi.hoisted(() => ({
  cloneDay: vi.fn(),
  cloneWeek: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/admin/dayActions", () => ({ cloneDay, cloneWeek, deleteDay: vi.fn() }));

import { DayCellMenu } from "@/components/admin/DayCellMenu";
import { CloneWeekButton } from "@/components/admin/CloneWeekButton";

const surfaces = [
  {
    name: "DayCellMenu",
    action: cloneDay,
    start: () => {
      vi.stubGlobal("prompt", vi.fn().mockReturnValueOnce("2").mockReturnValueOnce("lunes"));
      render(<DayCellMenu dayId="d1" seriesId="s1" />);
      fireEvent.click(screen.getByRole("button"));
      fireEvent.click(screen.getByText("Clonar a…"));
    },
  },
  {
    name: "CloneWeekButton",
    action: cloneWeek,
    start: () => {
      vi.stubGlobal("prompt", vi.fn().mockReturnValueOnce("2"));
      render(<CloneWeekButton seriesId="s1" week={1} />);
      fireEvent.click(screen.getByText("Clonar semana"));
    },
  },
];

describe.each(surfaces)("$name", ({ action, start }) => {
  const alert = vi.fn();
  const confirm = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    action.mockReset();
    confirm.mockReset().mockReturnValue(true);
    vi.stubGlobal("alert", alert);
    vi.stubGlobal("confirm", confirm);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows an error without offering to overwrite", async () => {
    action.mockResolvedValue({ error: "No se pudo completar la operación." });
    start();

    await waitFor(() => expect(alert).toHaveBeenCalledWith("Error: No se pudo completar la operación."));
    expect(confirm).not.toHaveBeenCalled();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("overwrites an occupied destination only after confirmation", async () => {
    action.mockResolvedValueOnce({ error: "Ocupado", occupied: true }).mockResolvedValueOnce({});
    start();

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(action.mock.calls.map((c) => c.at(-1))).toEqual([false, true]);
    expect(alert).not.toHaveBeenCalled();
  });

  it("stops when overwriting is declined", async () => {
    confirm.mockReturnValue(false);
    action.mockResolvedValue({ error: "Ocupado", occupied: true });
    start();

    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(action).toHaveBeenCalledTimes(1);
  });
});
