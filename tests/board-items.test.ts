import { test } from "node:test";
import assert from "node:assert/strict";
import type { Stroke } from "@/lib/types";
import { clampMove, itemAt, itemBox, moveItem, placePicture, resizeBoxed } from "@/lib/board-items";

const base = { by: "u1", color: "#000", size: 4 } as const;
const text: Stroke = { ...base, id: "t", kind: "text", pts: [0.1, 0.1], text: "Hello" };
const picture: Stroke = { ...base, id: "p", kind: "image", pts: [0.2, 0.2, 0.4, 0.4], src: "data:image/png;base64," };
const line: Stroke = { ...base, id: "l", kind: "pen", pts: [0.6, 0.8, 0.9, 0.8] };
const erased: Stroke = { ...base, id: "e", kind: "pen", eraser: true, pts: [0.6, 0.8, 0.9, 0.8] };
// Text measures 0.2 × 0.05 of the board here (the canvas measures it in the app).
const measure = (s: Stroke) => (s.kind === "text" ? { w: 0.2, h: 0.05 } : null);
const close = (a: number[], b: number[]) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < 1e-9, `${a} ≈ ${b}`));

test("text, pictures and drawings are found under the pointer", () => {
  const strokes = [picture, text, line];
  assert.equal(itemAt(strokes, 0.15, 0.12, measure)?.id, "t");
  assert.equal(itemAt(strokes, 0.4, 0.4, measure)?.id, "p");
  assert.equal(itemAt(strokes, 0.75, 0.8, measure)?.id, "l");
  // Near a pen line counts; well away from it doesn't.
  assert.equal(itemAt(strokes, 0.75, 0.81, measure)?.id, "l");
  assert.equal(itemAt(strokes, 0.75, 0.9, measure), undefined);
});

test("writing on a picture is picked before the picture under it", () => {
  const onTop: Stroke = { ...text, pts: [0.3, 0.3] };
  assert.equal(itemAt([onTop, picture], 0.35, 0.32, measure)?.id, "t");
});

test("eraser marks and other people's items are left alone", () => {
  assert.equal(itemAt([erased], 0.75, 0.8, measure), undefined);
  assert.equal(itemAt([text], 0.15, 0.12, measure, (s) => s.by === "someone else"), undefined);
});

test("moving keeps an item's shape", () => {
  close(moveItem(text, 0.1, 0.2).pts, [0.2, 0.3]);
  close(moveItem(picture, 0.1, 0.1).pts, [0.3, 0.3, 0.4, 0.4]);
  close(moveItem(line, -0.1, 0.05).pts, [0.5, 0.85, 0.8, 0.85]);
});

test("an item can't be dragged right off the board", () => {
  const box = itemBox(picture, measure)!;
  const { dx, dy } = clampMove(box, 5, -5);
  assert.ok(box.x + dx <= 0.96 && box.y + box.h + dy >= 0.04);
});

test("pictures keep their proportions when resized", () => {
  const r = resizeBoxed(picture, 0.8, 0.5);
  assert.ok(Math.abs(r.pts[2]! / r.pts[3]! - 1) < 1e-9);
  assert.ok(r.pts[2]! > 0.4);
});

test("a new picture fits on the board, centred, in its own proportions", () => {
  const [x, y, w, h] = placePicture(1600, 900);
  // A 16:9 photo on a 16:9 board is as wide (in board units) as it is tall.
  assert.ok(Math.abs(w! - h!) < 1e-9);
  assert.ok(Math.abs(x! + w! / 2 - 0.5) < 1e-9 && Math.abs(y! + h! / 2 - 0.5) < 1e-9);
  const [, , tw, th] = placePicture(600, 1200);
  assert.ok(th! <= 0.7 + 1e-9 && tw! < th!);
});
