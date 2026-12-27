/**
 * Live writing on the class board (spec section 32). A pen stroke grows many times a second, so
 * only its new points are sent while it is being drawn. Sending the whole stroke each time made a
 * six-second line cost half a megabyte, which queued behind itself on an ordinary connection and
 * showed up late on students' screens. The finished stroke is sent once, whole, so a screen that
 * missed something ends up the same as the teacher's.
 */

/** A ten-thousandth of the board's width is under a fifth of a pixel on a full HD screen. */
export const roundPoint = (n: number) => Math.round(n * 10_000) / 10_000;

/**
 * A stroke's points with `pts` put in from position `from`, or null when there is nothing to
 * change: they are here already, or points before them are missing (the finished stroke brings them).
 */
export function addInk(have: number[], from: number, pts: number[]): number[] | null {
  if (from > have.length || from + pts.length <= have.length) return null;
  return [...have.slice(0, from), ...pts];
}

/**
 * Holds what arrives from someone the room hasn't introduced yet. Their first message can overtake
 * the news that they joined, and dropping it left a student without the board until its next change.
 */
export class EarlyMessages {
  private held = new Map<string, (() => void)[]>();
  hold(identity: string, deliver: () => void) {
    const list = this.held.get(identity) ?? [];
    // Only the first moments of a class: never a store that grows.
    if (list.length >= 100 || (!list.length && this.held.size >= 50)) return;
    list.push(deliver);
    this.held.set(identity, list);
  }
  /** They are known now: what they sent is delivered, in order. */
  arrived(identity: string) {
    const list = this.held.get(identity);
    this.held.delete(identity);
    list?.forEach((deliver) => deliver());
  }
}

/** Runs something at most every so often. The last call is never lost: it runs when its turn comes, or at once when it `mustGo`. */
export class Pacer {
  private last = -Infinity;
  private timer: ReturnType<typeof setTimeout> | undefined;
  run(every: number, mustGo: boolean, fn: () => void) {
    clearTimeout(this.timer);
    const wait = this.last + every - performance.now();
    if (!mustGo && wait > 0) {
      this.timer = setTimeout(() => this.run(0, true, fn), wait);
      return;
    }
    this.last = performance.now();
    fn();
  }
  stop() {
    clearTimeout(this.timer);
  }
}
