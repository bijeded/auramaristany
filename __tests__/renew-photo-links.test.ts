import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { useRenewPhotoLinks } from "@/hooks/useRenewPhotoLinks";
import { SIGNED_URL_TTL_SECONDS, shouldRenewLinks } from "@/lib/storage/signed-url";

const TTL = SIGNED_URL_TTL_SECONDS * 1000;
const signedNow = () => [{ expiresAt: Date.now() + TTL }, { expiresAt: Date.now() + TTL }];

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("shouldRenewLinks", () => {
  it.each([
    ["vigentes", 1000, null, 999, false],
    ["recién vencidos", 1000, null, 1000, true],
    ["vencidos, renovados hace poco", 1000, 1000, 999 + TTL, false],
    ["vencidos otra vez", 1000, 1000, 1000 + TTL, true],
    ["sin fotos", undefined, null, 1000, false],
  ] as const)("%s", (_label, expiresAt, renewedAt, now, expected) => {
    expect(shouldRenewLinks({ expiresAt, renewedAt }, now)).toBe(expected);
  });
});

describe("useRenewPhotoLinks", () => {
  it("con los enlaces vigentes, una foto que falla no pide otros", () => {
    const { result } = renderHook(() => useRenewPhotoLinks(signedNow()));
    vi.advanceTimersByTime(TTL - 1000);
    result.current();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("ya vencidos, pide otros una sola vez aunque fallen muchas fotos", () => {
    const photos = signedNow();
    const { result } = renderHook(() => useRenewPhotoLinks(photos));
    vi.advanceTimersByTime(TTL);
    for (let i = 0; i < 20; i++) result.current();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("cuenta desde que se firmaron, no desde que se abrió la pestaña", () => {
    const photos = signedNow();
    vi.advanceTimersByTime(TTL + 1000);
    const { result } = renderHook(() => useRenewPhotoLinks(photos));
    result.current();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("con enlaces nuevos espera a que venzan ésos", () => {
    const { result, rerender } = renderHook(({ photos }) => useRenewPhotoLinks(photos), {
      initialProps: { photos: signedNow() },
    });
    vi.advanceTimersByTime(TTL);
    result.current();
    rerender({ photos: signedNow() });
    result.current();
    expect(refresh).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(TTL);
    result.current();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("con el reloj del dispositivo adelantado no entra en un ciclo", () => {
    const skewed = () => [{ expiresAt: Date.now() - TTL }];
    const { result, rerender } = renderHook(({ photos }) => useRenewPhotoLinks(photos), {
      initialProps: { photos: skewed() },
    });
    for (let i = 0; i < 5; i++) {
      result.current();
      rerender({ photos: skewed() });
    }
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  // Next responde a un refresh fallido navegando de verdad: sin red, eso cambia la página por la de error.
  it("sin conexión no pide nada, y al volver sí", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const photos = signedNow();
    const { result } = renderHook(() => useRenewPhotoLinks(photos));
    vi.advanceTimersByTime(TTL);
    result.current();
    expect(refresh).not.toHaveBeenCalled();

    online.mockReturnValue(true);
    result.current();
    expect(refresh).toHaveBeenCalledTimes(1);
    online.mockRestore();
  });

  it("sin fotos no hace nada", () => {
    const { result } = renderHook(() => useRenewPhotoLinks([]));
    result.current();
    expect(refresh).not.toHaveBeenCalled();
  });
});
