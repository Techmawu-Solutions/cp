import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { HOLD_MS, MaskRefiner, PACES, nextPace, startPace } from "@/lib/live/mask";

const W = 256;
const H = 144;
type Box = [x: number, y: number, w: number, h: number, sure: number];
/** A person in the middle: a head and shoulders reaching the bottom edge. */
const PERSON: Box[] = [
  [104, 30, 48, 50, 0.98],
  [70, 80, 116, 64, 0.98],
];
const scene = (boxes: Box[]) => {
  const c = new Float32Array(W * H);
  for (const [x, y, w, h, sure] of boxes) for (let j = y; j < Math.min(H, y + h); j++) for (let i = x; i < Math.min(W, x + w); i++) c[j * W + i] = Math.max(c[j * W + i]!, sure);
  return c;
};
const refine = (r: MaskRefiner, boxes: Box[], now = 0) => {
  const out = new Uint8ClampedArray(W * H);
  r.refine(scene(boxes), W, H, now, out);
  return out;
};
const shown = (m: Uint8ClampedArray, [x, y, w, h]: Box | number[]) => {
  let n = 0;
  for (let j = y!; j < y! + h!; j++) for (let i = x!; i < x! + w!; i++) n += m[j * W + i]!;
  return n / (255 * w! * h!);
};

describe("a camera background's cut-out", () => {
  test("a half-believed shirt isn't shown at all (it used to be see-through)", () => {
    const shirt: Box = [10, 20, 40, 50, 0.45];
    assert.equal(shown(refine(new MaskRefiner(), [...PERSON, shirt]), shirt), 0);
  });
  test("a shirt the model is sure about goes too, when it hangs apart from the person", () => {
    const shirt: Box = [10, 20, 40, 50, 0.95];
    const m = refine(new MaskRefiner(), [...PERSON, shirt]);
    assert.equal(shown(m, shirt), 0);
    assert.ok(shown(m, PERSON[1]!) > 0.99, "the person is whole");
  });
  test("a thin bridge doesn't tie it to the person", () => {
    const shirt: Box = [20, 40, 40, 50, 0.95];
    const m = refine(new MaskRefiner(), [...PERSON, shirt, [60, 84, 10, 2, 0.9]]);
    assert.ok(shown(m, shirt) < 0.02);
    assert.ok(shown(m, PERSON[0]!) > 0.99);
  });
  test("fingers stay on the hand they belong to", () => {
    const hand: Box = [186, 90, 30, 16, 0.95];
    const finger: Box = [214, 95, 12, 2, 0.95];
    assert.ok(shown(refine(new MaskRefiner(), [...PERSON, hand, finger]), finger) > 0.99);
  });
  test("a hand that comes apart from the arm stays for a moment, then goes", () => {
    const r = new MaskRefiner();
    const hand: Box = [200, 40, 20, 24, 0.95];
    refine(r, [...PERSON, hand, [186, 60, 24, 40, 0.95]], 0);
    let m = refine(r, [...PERSON, hand], 40);
    m = refine(r, [...PERSON, hand], HOLD_MS / 2);
    assert.ok(shown(m, hand) > 0.99, "still there");
    m = refine(r, [...PERSON, hand], HOLD_MS * 3);
    assert.equal(shown(m, hand), 0);
  });
  test("the person stays the main one when a bigger patch appears beside them", () => {
    const r = new MaskRefiner();
    const small: Box[] = [[110, 60, 36, 84, 0.98]];
    refine(r, small);
    const coat: Box = [2, 30, 40, 100, 0.9];
    const m = refine(r, [...small, coat], 40);
    assert.ok(shown(m, small[0]!) > 0.99);
    assert.equal(shown(m, coat), 0);
  });
  test("a person who moves leaves no ghost behind", () => {
    const r = new MaskRefiner();
    refine(r, [[60, 40, 50, 104, 0.98]]);
    const m = refine(r, [[130, 40, 50, 104, 0.98]], 40);
    assert.equal(shown(m, [60, 40, 50, 104]), 0);
    assert.ok(shown(m, [130, 40, 50, 104]) > 0.99);
  });
  test("a flickering edge is steadied", () => {
    const r = new MaskRefiner();
    const at = (c: number) => refine(r, [...PERSON, [186, 100, 1, 40, c]], 0)[120 * W + 186]!;
    at(0.6);
    const raw = 255 * ((0.7 - 0.6) / 0.35);
    assert.ok(Math.abs(at(0.7) - at(0.6)) < raw);
  });
  test("nobody in the picture shows nobody", () => {
    assert.equal(shown(refine(new MaskRefiner(), []), [0, 0, W, H]), 0);
  });
});

describe("the effect's pace", () => {
  test("slows down on a device that can't keep up, and doesn't bounce back", () => {
    let p = startPace(0);
    let t = 0;
    for (; t < 30_000; t += 50) p = nextPace(p, 50, t);
    assert.ok(PACES[p.step]! <= 12);
    const settled = p.step;
    for (; t < 60_000; t += 80) p = nextPace(p, 50, t);
    assert.equal(p.step, settled);
  });
  test("a fast device stays at full pace, and one that recovers climbs back", () => {
    let p = startPace(0);
    for (let t = 0; t < 10_000; t += 40) p = nextPace(p, 8, t);
    assert.equal(p.step, 0);
    p = { ...p, step: 3, at: 10_000 };
    for (let t = 10_000; t < 60_000; t += 80) p = nextPace(p, 6, t);
    assert.equal(p.step, 0);
  });
  test("the slow first frames while the model warms up don't hold a good device back", () => {
    let p = startPace(0);
    for (let k = 0, t = 0; t < 10_000; k++, t += 40) p = nextPace(p, k < 2 ? 900 : 15, t);
    assert.equal(p.step, 0);
  });
  test("an ordinary laptop that was slowed at the start climbs back to 15 frames a second", () => {
    let p = { ...startPace(0), step: 4, cost: 90 };
    for (let t = 0; t < 60_000; t += 80) p = nextPace(p, 31, t);
    assert.equal(PACES[p.step], 15);
  });
});
