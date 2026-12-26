import { describe, expect, it } from "vitest";

import {
  coverCrop,
  exportPixelRatio,
  MAX_CANVAS_AREA,
} from "@/lib/day-of-music/export-geometry";

describe("exportPixelRatio", () => {
  it("keeps 2x for a poster that fits the canvas limit", () => {
    expect(exportPixelRatio(1100, 1495)).toBe(2);
  });

  it("scales a very tall poster down to the limit", () => {
    const ratio = exportPixelRatio(1100, 5031);
    expect(ratio).toBeLessThan(2);
    expect(
      Math.floor(1100 * ratio) * Math.floor(5031 * ratio),
    ).toBeLessThanOrEqual(MAX_CANVAS_AREA);
  });
});

describe("coverCrop", () => {
  it("uses the whole of a square picture in a square box", () => {
    expect(coverCrop(400, 400, 148, 148)).toEqual({
      x: 0,
      y: 0,
      w: 400,
      h: 400,
    });
  });

  it("crops the long side evenly", () => {
    expect(coverCrop(600, 400, 100, 100)).toEqual({
      x: 100,
      y: 0,
      w: 400,
      h: 400,
    });
    expect(coverCrop(400, 600, 100, 100)).toEqual({
      x: 0,
      y: 100,
      w: 400,
      h: 400,
    });
  });
});
