import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const { loadPage } = vi.hoisted(() => ({ loadPage: vi.fn() }));
vi.mock("@/lib/load-page", () => ({ loadPage }));
vi.mock("@/app/fonts", () => ({ fontVariables: "" }));

import NotFound from "@/app/not-found";
import PortalNotFound from "@/app/portal/not-found";
import AdminNotFound from "@/app/admin/not-found";
import RootError from "@/app/error";
import PortalError from "@/app/portal/error";
import AdminError from "@/app/admin/error";
import GlobalError from "@/app/global-error";

beforeEach(() => loadPage.mockReset());

describe("página que no existe", () => {
  it.each([
    ["general", NotFound],
    ["portal", PortalNotFound],
    ["admin", AdminNotFound],
  ])("%s: lo dice y ofrece volver", (_name, Page) => {
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("No encontramos esta página");
    expect(screen.getByRole("link", { name: "Volver al inicio" })).toHaveAttribute("href", "/");
  });
});

describe("página que falla", () => {
  const error = Object.assign(new Error('relation "program_variants" does not exist'), { digest: "1234567" });

  // `global-error` trae su propio <html>, que jsdom avisa al anidar.
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));

  it.each([
    ["general", RootError],
    ["portal", PortalError],
    ["admin", AdminError],
    ["toda la app", GlobalError],
  ])("%s: ofrece reintentar y volver, sin detalles internos", (_name, Page) => {
    const retry = vi.fn();
    const { baseElement } = render(<Page error={error} retry={retry} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Algo salió mal");
    expect(baseElement.textContent).not.toMatch(/program_variants|1234567/);

    fireEvent.click(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(retry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Volver al inicio" }));
    expect(loadPage).toHaveBeenCalledWith("/");
  });
});
