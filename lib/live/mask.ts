/**
 * Turns the segmentation model's guess (how sure it is that each pixel is a person, 0 to 1) into
 * the cut-out a camera background uses (spec section 32, "Camera background"). The model often
 * half-believes that a shirt on a hanger is a person. Three things keep such objects out:
 *
 *  1. unsure pixels are left out, not shown half-transparent;
 *  2. only the main person is kept: other patches go, even confident ones, and a patch that
 *     touches the person by a thin bridge is split from them first;
 *  3. each pixel is steadied over time, so edges don't shimmer.
 *
 * A part of the person that comes apart from them (a raised hand whose arm leaves the picture)
 * is kept for a moment. An object that overlaps the person broadly, and that the model is sure
 * about, can't be told apart here: that is the model's limit.
 */
const UNSURE = 0.4;
const SURE = 0.75;
const SOLID = 0.5;
/** How long a patch that came apart from the person stays. */
export const HOLD_MS = 2500;
/** Only something clearly smaller than the person can be a part of them. */
const PART = 0.35;
/** Smaller than this share of the picture isn't a person, nor a part of one worth keeping: a hand is bigger, a strip of a shirt often isn't. */
const TINY = 0.004;

export class MaskRefiner {
  private w = 0;
  private h = 0;
  private smooth = new Float32Array(0);
  private holdUntil = new Float64Array(0);
  private wasMain = new Uint8Array(0);
  private label = new Int32Array(0);
  private queue = new Int32Array(0);
  private core = new Uint8Array(0);
  private keep = new Uint8Array(0);
  private fresh = true;

  private size(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    const n = w * h;
    this.w = w;
    this.h = h;
    this.smooth = new Float32Array(n);
    this.holdUntil = new Float64Array(n);
    this.wasMain = new Uint8Array(n);
    this.label = new Int32Array(n);
    this.queue = new Int32Array(n);
    this.core = new Uint8Array(n);
    this.keep = new Uint8Array(n);
    this.fresh = true;
  }

  /** Writes how opaque each pixel of the person is, 0 to 255, into `out`. */
  refine(conf: ArrayLike<number>, w: number, h: number, now: number, out: Uint8ClampedArray | Uint8Array): void {
    this.size(w, h);
    const { smooth, holdUntil, wasMain, label, queue, core, keep } = this;
    const n = w * h;
    // Steady small changes; follow big ones (movement) at once, so nothing trails behind the person.
    for (let i = 0; i < n; i++) {
      const c = conf[i]!;
      if (this.fresh) smooth[i] = c;
      else {
        const d = c - smooth[i]!;
        smooth[i] = smooth[i]! + d * Math.min(1, 0.4 + 1.6 * Math.abs(d));
      }
    }
    this.fresh = false;

    // What stays solid after peeling one pixel off every edge: thin bridges disappear.
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++)
        core[i] = smooth[i]! >= SOLID && (x === 0 || smooth[i - 1]! >= SOLID) && (x === w - 1 || smooth[i + 1]! >= SOLID) && (y === 0 || smooth[i - w]! >= SOLID) && (y === h - 1 || smooth[i + w]! >= SOLID) ? 1 : 0;

    // Name the patches.
    label.fill(0);
    const patches: { area: number; main: number; held: number; cx: number; bottom: boolean }[] = [];
    for (let s = 0; s < n; s++) {
      if (!core[s] || label[s]) continue;
      const id = patches.length + 1;
      const p = { area: 0, main: 0, held: 0, cx: 0, bottom: false };
      let head = 0;
      let tail = 0;
      queue[tail++] = s;
      label[s] = id;
      while (head < tail) {
        const i = queue[head++]!;
        const x = i % w;
        p.area++;
        p.cx += x;
        if (wasMain[i]) p.main++;
        if (holdUntil[i]! > now) p.held++;
        if (i >= n - w) p.bottom = true;
        if (x > 0 && core[i - 1] && !label[i - 1]) {
          label[i - 1] = id;
          queue[tail++] = i - 1;
        }
        if (x < w - 1 && core[i + 1] && !label[i + 1]) {
          label[i + 1] = id;
          queue[tail++] = i + 1;
        }
        if (i >= w && core[i - w] && !label[i - w]) {
          label[i - w] = id;
          queue[tail++] = i - w;
        }
        if (i < n - w && core[i + w] && !label[i + w]) {
          label[i + w] = id;
          queue[tail++] = i + w;
        }
      }
      p.cx /= p.area;
      patches.push(p);
    }

    // The main person: big, near the middle, rising from the bottom edge, and who it was a moment ago.
    let main = 0;
    let best = 0;
    patches.forEach((p, k) => {
      if (p.area < n * TINY) return;
      const centred = 1 - Math.abs(p.cx / w - 0.5) * 0.8;
      const score = p.area * centred * (p.bottom ? 1.3 : 1) * (p.main > p.area * 0.4 ? 1.6 : 1);
      if (score > best) {
        best = score;
        main = k + 1;
      }
    });
    const mainArea = main ? patches[main - 1]!.area : 0;
    const kept = patches.map((p, k) => k + 1 === main || (p.held > p.area * 0.25 && p.area >= n * TINY && p.area < mainArea * PART));

    // Every solid pixel joins the nearest patch, so thin parts (fingers) return to their owner and a bridge is shared out.
    let head = 0;
    let tail = 0;
    for (let i = 0; i < n; i++) if (label[i]) queue[tail++] = i;
    while (head < tail) {
      const i = queue[head++]!;
      const id = label[i]!;
      const x = i % w;
      if (x > 0 && !label[i - 1] && smooth[i - 1]! >= SOLID) {
        label[i - 1] = id;
        queue[tail++] = i - 1;
      }
      if (x < w - 1 && !label[i + 1] && smooth[i + 1]! >= SOLID) {
        label[i + 1] = id;
        queue[tail++] = i + 1;
      }
      if (i >= w && !label[i - w] && smooth[i - w]! >= SOLID) {
        label[i - w] = id;
        queue[tail++] = i - w;
      }
      if (i < n - w && !label[i + w] && smooth[i + w]! >= SOLID) {
        label[i + w] = id;
        queue[tail++] = i + w;
      }
    }
    for (let i = 0; i < n; i++) {
      const id = label[i]!;
      const isMain = id !== 0 && id === main;
      keep[i] = id !== 0 && kept[id - 1] ? 1 : 0;
      wasMain[i] = isMain ? 1 : 0;
      if (isMain) holdUntil[i] = now + HOLD_MS;
      else if (keep[i] && holdUntil[i]! <= now) holdUntil[i] = this.heldNear(i, now);
    }

    // Soft edges: only beside what is kept, never around something that was left out.
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        const c = smooth[i]!;
        const beside =
          keep[i] === 1 ||
          (label[i] === 0 && c > UNSURE && ((x > 0 && keep[i - 1] === 1) || (x < w - 1 && keep[i + 1] === 1) || (y > 0 && keep[i - w] === 1) || (y < h - 1 && keep[i + w] === 1)));
        out[i] = beside ? Math.round(255 * Math.min(1, Math.max(0, (c - UNSURE) / (SURE - UNSURE)))) : 0;
      }
  }

  /** A moving part keeps the time left of the pixels it moves off, never more. */
  private heldNear(i: number, now: number): number {
    const { holdUntil, w } = this;
    let until = 0;
    for (const j of [i - 1, i + 1, i - w, i + w]) {
      const t = holdUntil[j] ?? 0;
      if (t > now && t > until) until = t;
    }
    return until;
  }
}

/** Frames per second a background can run at, fastest first. */
export const PACES = [24, 20, 15, 12, 10] as const;
export interface Pace {
  step: number;
  /** Smoothed milliseconds each frame costs. */
  cost: number;
  /** When the step last changed. */
  at: number;
}
export const startPace = (now: number, weak = false): Pace => ({ step: weak ? 2 : 0, cost: 0, at: now });

/** Slows the effect down when a frame costs too much of its time slot, and speeds up again only with plenty to spare. */
export function nextPace(p: Pace, frameMs: number, now: number): Pace {
  const slot = 1000 / PACES[p.step]!;
  // One stall (the first frame while the model warms up, a window opening) mustn't count as a slow device.
  const spent = Math.min(frameMs, slot * 1.5);
  const cost = p.cost ? p.cost + (spent - p.cost) * 0.1 : Math.min(spent, slot * 0.5);
  if (p.step < PACES.length - 1 && now - p.at > 2_000 && cost > slot * 0.65) return { step: p.step + 1, cost, at: now };
  if (p.step > 0 && now - p.at > 10_000 && cost < (1000 / PACES[p.step - 1]!) * 0.5) return { step: p.step - 1, cost, at: now };
  return { ...p, cost };
}
