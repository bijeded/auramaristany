import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

const { row, notFound } = vi.hoisted(() => ({
  row: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    const query = { select: () => query, eq: () => query, single: async () => row(), maybeSingle: async () => row() };
    return { from: () => query, auth: { getUser: async () => ({ data: { user: null } }) } };
  },
}));

import CheckoutPage from "@/app/(marketing)/checkout/[variantSlug]/page";
import CheckoutNotFound from "@/app/(marketing)/checkout/[variantSlug]/not-found";
import { AURA_SITE_URL } from "@/lib/site";

const open = () => CheckoutPage({ params: Promise.resolve({ variantSlug: "strong-fit" }) });

beforeEach(() => {
  notFound.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("checkout", () => {
  it("muestra el programa", async () => {
    row.mockReturnValue({
      data: { id: "v1", name: "Strong & Fit", price_mxn: 999, programs: null },
      error: null,
    });
    render(await open());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Strong & Fit");
  });

  it("un programa que no existe o está cerrado no se encuentra", async () => {
    row.mockReturnValue({ data: null, error: null });
    await expect(open()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  // Decir "no está disponible" de un programa a la venta pierde a quien venía a comprar.
  it("si no se pudo leer, falla en vez de decir que no existe", async () => {
    row.mockReturnValue({ data: null, error: { message: "timeout", code: "57014" } });
    await expect(open()).rejects.toThrow("program_variants");
    expect(notFound).not.toHaveBeenCalled();
  });

  it("el aviso lleva al sitio de Aura", () => {
    render(<CheckoutNotFound />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Este programa no está disponible");
    expect(screen.getByRole("link", { name: "Ver los programas" })).toHaveAttribute("href", AURA_SITE_URL);
  });
});
