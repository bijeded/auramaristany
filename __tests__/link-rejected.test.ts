import { describe, it, expect } from "vitest";
import type { AuthError } from "@supabase/supabase-js";
import { isLinkRejected } from "@/lib/auth/link-rejected";

describe("isLinkRejected", () => {
  it.each([
    [403, true],
    [422, true],
    [0, false],
    [429, false],
    [500, false],
    [undefined, false],
  ])("estado %s → %s", (status, expected) => {
    expect(isLinkRejected({ status } as AuthError)).toBe(expected);
  });
});
