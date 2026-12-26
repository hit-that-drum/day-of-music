// export-geometry.ts — the arithmetic behind the PNG export (save-card.ts),
// kept free of the DOM so it can be unit-tested.

/** Sharpness the posters are exported at. */
const PIXEL_RATIO = 2;

/** iOS Safari's canvas limit (4096 × 4096). A larger canvas comes out blank
 *  there, without an error. */
export const MAX_CANVAS_AREA = 16_777_216;

/** The ratio to export a `width` × `height` px card at: 2, or whatever still
 *  fits the canvas limit for a very tall one (a stats poster with dozens of
 *  five-star albums). */
export function exportPixelRatio(width: number, height: number): number {
  return Math.min(PIXEL_RATIO, Math.sqrt(MAX_CANVAS_AREA / (width * height)));
}

/** The part of a `w` × `h` picture that `object-fit: cover` shows in a
 *  `boxW` × `boxH` box: the largest centred area with the box's proportions. */
export function coverCrop(w: number, h: number, boxW: number, boxH: number) {
  const scale = Math.max(boxW / w, boxH / h);
  const cropW = boxW / scale;
  const cropH = boxH / scale;
  return { x: (w - cropW) / 2, y: (h - cropH) / 2, w: cropW, h: cropH };
}
