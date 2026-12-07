import { describe, expect, it } from "vitest";

import { dayConflict, planEntryEdit } from "@/lib/day-of-music/entry-edit";

describe("planEntryEdit", () => {
  it("keeps an entry left on its own day in place", () => {
    expect(planEntryEdit("2026-12-01", ["2026-12-01"])).toEqual({ kind: "update" });
    // The day set, not the click count: a day picked twice is still one day.
    expect(planEntryEdit("2026-12-01", ["2026-12-01", "2026-12-01"])).toEqual({ kind: "update" });
  });

  it("moves an entry given exactly one other day", () => {
    expect(planEntryEdit("2026-12-01", ["2026-11-28"])).toEqual({ kind: "move", to: "2026-11-28" });
  });

  it("logs on every picked day, dropping its own day only when unpicked", () => {
    expect(planEntryEdit("2026-12-01", ["2026-12-03", "2026-12-01"])).toEqual({
      kind: "relog",
      days: ["2026-12-01", "2026-12-03"],
      dropOriginal: false,
    });
    expect(planEntryEdit("2026-12-01", ["2026-12-05", "2026-11-30"])).toEqual({
      kind: "relog",
      days: ["2026-11-30", "2026-12-05"],
      dropOriginal: true,
    });
  });
});

describe("dayConflict", () => {
  const board = {
    "2026-12-01": { title: "Own" },
    "2026-12-02": { title: "Blue" },
    "2026-12-04": { title: "Red" },
  };

  it("is null when every picked day is free, or is the entry's own", () => {
    expect(dayConflict(["2026-12-03"], board)).toBeNull();
    expect(dayConflict(["2026-12-01", "2026-12-03"], board, { ownDate: "2026-12-01" })).toBeNull();
    expect(
      dayConflict(["2026-12-01"], board, { ownDate: "2026-12-01", editing: true }),
    ).toBeNull();
  });

  it("names the entries a save would replace, earliest first", () => {
    expect(dayConflict(["2026-12-04", "2026-12-02", "2026-12-03"], board)).toEqual({
      kind: "replace",
      days: [
        { date: "2026-12-02", title: "Blue" },
        { date: "2026-12-04", title: "Red" },
      ],
    });
    // Replacing an album (not editing): one other day is a replace, not a swap.
    expect(dayConflict(["2026-12-02"], board, { ownDate: "2026-12-01" })).toEqual({
      kind: "replace",
      days: [{ date: "2026-12-02", title: "Blue" }],
    });
  });

  it("calls an edit's move onto a logged day a swap", () => {
    expect(dayConflict(["2026-12-02"], board, { ownDate: "2026-12-01", editing: true })).toEqual({
      kind: "swap",
      day: { date: "2026-12-02", title: "Blue" },
    });
    // With its own day still picked, the other day is logged over, not swapped.
    expect(
      dayConflict(["2026-12-01", "2026-12-02"], board, { ownDate: "2026-12-01", editing: true }),
    ).toEqual({ kind: "replace", days: [{ date: "2026-12-02", title: "Blue" }] });
  });
});
