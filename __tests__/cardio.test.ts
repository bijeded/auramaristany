// __tests__/cardio.test.ts
import { describe, it, expect } from "vitest";
import { cardioRange, zoneBar } from "@/lib/content/cardio";

describe("cardioRange — Zona 2", () => {
  it("computes floor and ceiling for age 50", () => {
    // (220-50)=170 → 170*0.6=102, 170*0.7=119
    expect(cardioRange(2, 50)).toEqual({ suelo: 102, cielo: 119 });
  });

  it("rounds to nearest integer for age 45", () => {
    // (220-45)=175 → 175*0.6=105, 175*0.7=122.5 → 123
    expect(cardioRange(2, 45)).toEqual({ suelo: 105, cielo: 123 });
  });

  it("returns nulls for non-finite input", () => {
    expect(cardioRange(2, NaN)).toEqual({ suelo: null, cielo: null });
  });
});

describe("cardioRange — Zona 3", () => {
  it("computes floor and ceiling for age 50", () => {
    // 170*0.7=119, 170*0.8=136
    expect(cardioRange(3, 50)).toEqual({ suelo: 119, cielo: 136 });
  });

  it("rounds to nearest integer for age 45", () => {
    // 175*0.7=122.5 → 123 (en punto flotante daría 122), 175*0.8=140
    expect(cardioRange(3, 45)).toEqual({ suelo: 123, cielo: 140 });
  });

  it("returns nulls for an invalid age", () => {
    expect(cardioRange(3, 0)).toEqual({ suelo: null, cielo: null });
    expect(cardioRange(3, NaN)).toEqual({ suelo: null, cielo: null });
  });
});

describe("zoneBar", () => {
  it("places each zone on a bar that spans 50%–100% of the maximum", () => {
    expect(zoneBar(2)).toEqual({ left: 20, width: 20 });
    expect(zoneBar(3)).toEqual({ left: 40, width: 20 });
  });

  it("Zona 3 starts where Zona 2 ends", () => {
    const z2 = zoneBar(2);
    expect(zoneBar(3).left).toBe(z2.left + z2.width);
  });
});
