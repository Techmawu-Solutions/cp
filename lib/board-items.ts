import type { Stroke } from "@/lib/types";

/**
 * Picking and moving whiteboard items (spec section 32): the Select tool finds
 * the item under the pointer, drags it, and resizes pictures and graphs. Board
 * coordinates are 0–1 across and down a 16:9 board, so one unit down is 9/16
 * of one unit across on screen.
 */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Size in board units of text and formulas, which only the canvas can measure. */
export type Measure = (s: Stroke) => { w: number; h: number } | null;

const ASPECT = 16 / 9;

/** Pictures and graphs are placed as a box: pts = x, y, width, height. */
export const isBoxed = (s: Stroke) => s.kind === "image" || s.kind === "graph";
/** Eraser marks belong to the ink around them, so they are never picked up on their own. */
export const isMovable = (s: Stroke) => !s.eraser;

/** The area an item covers, in board units. */
export function itemBox(s: Stroke, measure: Measure): Box | null {
  const kind = s.kind ?? "pen";
  if (isBoxed(s)) {
    const [x = 0, y = 0, w = 0, h = 0] = s.pts;
    return { x, y, w, h };
  }
  if (kind === "text" || kind === "math") {
    const size = measure(s);
    return size ? { x: s.pts[0] ?? 0, y: s.pts[1] ?? 0, ...size } : null;
  }
  if (s.pts.length < 2) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i + 1 < s.pts.length; i += 2) {
    x0 = Math.min(x0, s.pts[i]!);
    x1 = Math.max(x1, s.pts[i]!);
    y0 = Math.min(y0, s.pts[i + 1]!);
    y1 = Math.max(y1, s.pts[i + 1]!);
  }
  // Half the line width on every side.
  const pad = s.size / 2000;
  return { x: x0 - pad, y: y0 - pad * ASPECT, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 * ASPECT };
}

/** Distance from a point to a segment, measured on screen (y scaled to x units). */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const k = 1 / ASPECT;
  const [x, y, x0, y0, x1, y1] = [px, py * k, ax, ay * k, bx, by * k];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len)) : 0;
  return Math.hypot(x - (x0 + t * dx), y - (y0 + t * dy));
}

const inBox = (b: Box, x: number, y: number, slack = 0) => x >= b.x - slack && x <= b.x + b.w + slack && y >= b.y - slack * ASPECT && y <= b.y + b.h + slack * ASPECT;

/** Whether (x, y) is on the item: on the line for pen strokes, lines and arrows; inside the box for everything else. */
export function hitsItem(s: Stroke, x: number, y: number, measure: Measure, tolerance = 0.012): boolean {
  const kind = s.kind ?? "pen";
  const box = itemBox(s, measure);
  if (!box || !inBox(box, x, y, tolerance)) return false;
  if (kind === "pen" || kind === "line" || kind === "arrow") {
    const reach = Math.max(tolerance, s.size / 2000);
    if (s.pts.length === 2) return segDist(x, y, s.pts[0]!, s.pts[1]!, s.pts[0]!, s.pts[1]!) <= reach;
    for (let i = 0; i + 3 < s.pts.length; i += 2) if (segDist(x, y, s.pts[i]!, s.pts[i + 1]!, s.pts[i + 2]!, s.pts[i + 3]!) <= reach) return true;
    return false;
  }
  return true;
}

/**
 * The item under the pointer that `canMove` allows, top-most first. Pictures
 * are painted under the writing, so they are only picked when nothing written
 * on top of them is under the pointer.
 */
export function itemAt(strokes: Stroke[], x: number, y: number, measure: Measure, canMove: (s: Stroke) => boolean = () => true): Stroke | undefined {
  const candidates = strokes.filter((s) => isMovable(s) && canMove(s));
  const order = [...candidates.filter((s) => s.kind !== "image").reverse(), ...candidates.filter((s) => s.kind === "image").reverse()];
  return order.find((s) => hitsItem(s, x, y, measure));
}

/** The item moved by (dx, dy). */
export function moveItem(s: Stroke, dx: number, dy: number): Stroke {
  if (isBoxed(s)) {
    const [x = 0, y = 0, w = 0, h = 0] = s.pts;
    return { ...s, pts: [x + dx, y + dy, w, h] };
  }
  return { ...s, pts: s.pts.map((v, i) => v + (i % 2 ? dy : dx)) };
}

/** Limits a drag so at least `keep` of the item stays on the board. */
export function clampMove(box: Box, dx: number, dy: number, keep = 0.04) {
  return {
    dx: Math.min(1 - keep - box.x, Math.max(keep - box.x - box.w, dx)),
    dy: Math.min(1 - keep - box.y, Math.max(keep - box.y - box.h, dy)),
  };
}

/**
 * A picture or graph resized by dragging its bottom-right corner to (x, y).
 * Pictures keep their shape; nothing gets smaller than a few percent of the board.
 */
export function resizeBoxed(s: Stroke, x: number, y: number, min = 0.04): Stroke {
  const [bx = 0, by = 0, bw = 0, bh = 0] = s.pts;
  let w = Math.max(min, Math.min(1.5, x - bx));
  let h = Math.max(min * ASPECT, Math.min(1.5, y - by));
  if (s.kind === "image" && bw > 0 && bh > 0) {
    // Follow whichever side the pointer moved further, keeping the picture's proportions.
    const ratio = bh / bw;
    if (h / w > ratio) w = h / ratio;
    else h = w * ratio;
  }
  return { ...s, pts: [bx, by, w, h] };
}

/**
 * Where a w × h pixel picture goes on the board: centred, at most `maxW` of
 * the board wide and `maxH` of it high, keeping its shape.
 */
export function placePicture(w: number, h: number, maxW = 0.5, maxH = 0.7, at?: { x: number; y: number }): number[] {
  // Board units per pixel so that it fits both limits (one unit down is 9/16 of one across).
  const bw = Math.min(maxW, (maxH * w) / (h * ASPECT));
  const bh = (bw * h * ASPECT) / w;
  const x = at ? Math.min(1 - bw, Math.max(0, at.x - bw / 2)) : (1 - bw) / 2;
  const y = at ? Math.min(1 - bh, Math.max(0, at.y - bh / 2)) : (1 - bh) / 2;
  return [x, y, bw, bh];
}
