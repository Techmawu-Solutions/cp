/**
 * The end of a live class (spec section 33.1). A class ends by itself at its
 * planned end, so everyone is told near it and the teacher can add time.
 */

/** How near the end is: `soon` in the last five minutes, `last` in the last one. A class on a break isn't running out. */
export type TimeStage = "none" | "soon" | "last";

export const SOON_SECONDS = 5 * 60;
export const LAST_SECONDS = 60;

export function timeStage(left: number, onBreak: boolean): TimeStage {
  if (onBreak || left > SOON_SECONDS) return "none";
  return left > LAST_SECONDS ? "soon" : "last";
}

/** Minutes the teacher can add with one press. */
export const EXTRA_MINUTES = [5, 10, 15, 30] as const;
/** The longest a class can be, added time included (the server's rule). */
export const LONGEST_MINUTES = 360;

/** What can still be added to a class planned for `planned` minutes that already got `added` more. */
export function extraChoices(planned: number, added: number): number[] {
  return EXTRA_MINUTES.filter((m) => planned + added + m <= LONGEST_MINUTES);
}

/** Two soft notes. The teacher may be sharing another window and not looking at the class. */
export function chime() {
  try {
    const ctx = new AudioContext();
    for (const [i, hz] of [660, 880].entries()) {
      const at = ctx.currentTime + i * 0.22;
      const tone = ctx.createOscillator();
      const level = ctx.createGain();
      tone.frequency.value = hz;
      level.gain.setValueAtTime(0, at);
      level.gain.linearRampToValueAtTime(0.12, at + 0.02);
      level.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
      tone.connect(level).connect(ctx.destination);
      tone.start(at);
      tone.stop(at + 0.45);
    }
    setTimeout(() => void ctx.close(), 1200);
  } catch {
    // No sound on this device: the bar still shows.
  }
}
