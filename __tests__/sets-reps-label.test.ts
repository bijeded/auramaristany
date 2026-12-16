import { describe, it, expect } from "vitest";
import { describeTarget, logTarget, repsPlaceholder } from "@/lib/content/sets-reps-label";

const counted = (sets: number, reps: string) => ({ sets, reps });
const timed = (work_seconds: number, reps = "12") => ({ sets: 3, reps, work_seconds });

// A14 — Target volume names its units: "4 series × 12 repeticiones".
// `sets` is a number; `reps` is free text authored by Aura, so the noun is
// appended only when the value is actually a repetition count.
describe("describeTarget — counted", () => {
  it.each([
    ["a fixed repetition count", 4, "12", "4 series × 12 repeticiones"],
    ["a range written with 'a'", 4, "10 a 12", "4 series × 10 a 12 repeticiones"],
    ["a range written with a hyphen", 4, "10-12", "4 series × 10-12 repeticiones"],
    ["a range written with an en dash", 4, "10 – 12", "4 series × 10 – 12 repeticiones"],
    ["surrounding whitespace", 4, " 12 ", "4 series × 12 repeticiones"],
    ["a duration typed as text", 4, "30 seg", "4 series × 30 seg"],
    ["AMRAP", 4, "AMRAP", "4 series × AMRAP"],
    ["a qualified count", 4, "12 por lado", "4 series × 12 por lado"],
    ["an empty value", 4, "", "4 series"],
    ["a blank value", 4, "   ", "4 series"],
  ])("words %s", (_label, sets, reps, expected) => {
    expect(describeTarget(counted(sets, reps))).toEqual({ volume: expected, activity: null });
  });
});

describe("describeTarget — timed", () => {
  it.each([
    [45, "45 seg"],
    [60, "1 min"],
    [90, "1:30 min"],
  ])("gives %i seconds of activity as its own item", (seconds, expected) => {
    expect(describeTarget(timed(seconds))).toEqual({ volume: "3 series", activity: expected });
  });

  it("ignores the repetitions left from before it was timed", () => {
    expect(describeTarget(timed(45, "45")).volume).toBe("3 series");
  });
});

describe("the log box", () => {
  it("heads a counted exercise with its repetitions and suggests them", () => {
    expect(logTarget(counted(4, "12"))).toBe("4 series de 12 reps");
    expect(repsPlaceholder(counted(4, "12"))).toBe("12");
  });

  it("does not call repetitions what is not a repetition count", () => {
    expect(logTarget(counted(3, "al fallo"))).toBe("3 series × al fallo");
    expect(logTarget(counted(4, "30 seg"))).toBe("4 series × 30 seg");
    expect(logTarget(counted(3, " "))).toBe("3 series");
  });

  it("keeps the noun for a range", () => {
    expect(logTarget(counted(4, "10 a 12"))).toBe("4 series de 10 a 12 reps");
  });

  it("heads a timed exercise with its seconds and does not suggest them as repetitions", () => {
    expect(logTarget(timed(45, "45"))).toBe("3 series de 45 seg");
    expect(repsPlaceholder(timed(45, "45"))).toBe("0");
  });
});
