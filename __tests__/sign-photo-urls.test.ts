import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { signPhotoUrls } from "@/lib/storage/sign-photo-urls";
import { SIGNED_URL_TTL_SECONDS } from "@/lib/storage/signed-url";

const createSignedUrls = vi.fn();
const from = vi.fn(() => ({ createSignedUrls }));
const client = { storage: { from } } as unknown as Parameters<typeof signPhotoUrls>[0];

const row = (id: string) => ({ id, storage_path: `u1/${id}.jpg`, taken_at: "2026-12-01", caption: null });
const signed = (id: string) => ({ path: `u1/${id}.jpg`, signedUrl: `https://s.test/${id}`, error: null });

beforeEach(() => {
  createSignedUrls.mockReset();
  from.mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe("signPhotoUrls", () => {
  it("firma todas en una llamada y conserva el orden de las filas", async () => {
    vi.spyOn(Date, "now").mockReturnValue(1_000);
    const expiresAt = 1_000 + SIGNED_URL_TTL_SECONDS * 1000;
    createSignedUrls.mockResolvedValue({ data: [signed("b"), signed("a")], error: null });

    const photos = await signPhotoUrls(client, [row("a"), row("b")]);

    expect(from).toHaveBeenCalledWith("progress");
    expect(createSignedUrls.mock.calls).toEqual([[["u1/a.jpg", "u1/b.jpg"], SIGNED_URL_TTL_SECONDS]]);
    expect(photos).toEqual([
      { id: "a", url: "https://s.test/a", photoDate: "2026-12-01", caption: null, expiresAt },
      { id: "b", url: "https://s.test/b", photoDate: "2026-12-01", caption: null, expiresAt },
    ]);
  });

  it("deja fuera la que no se pudo firmar, sin perder las demás", async () => {
    createSignedUrls.mockResolvedValue({
      data: [{ path: "u1/a.jpg", signedUrl: null, error: "Object not found" }, signed("b")],
      error: null,
    });

    expect((await signPhotoUrls(client, [row("a"), row("b")])).map((p) => p.id)).toEqual(["b"]);
  });

  it("sin fotos no llama a Storage", async () => {
    expect(await signPhotoUrls(client, [])).toEqual([]);
    expect(createSignedUrls).not.toHaveBeenCalled();
  });

  it("si falla la llamada completa, lo registra y no devuelve fotos", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("storage caído");
    createSignedUrls.mockResolvedValue({ data: null, error });

    expect(await signPhotoUrls(client, [row("a")])).toEqual([]);
    expect(log).toHaveBeenCalledWith("[signPhotoUrls]", error);
  });
});
