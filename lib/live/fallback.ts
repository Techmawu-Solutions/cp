/**
 * When to drop to sound only (spec section 32, "Video quality and slow connections"). LiveKit
 * already lowers the picture as a connection slows; this is the step after that, for a
 * connection that stays poor. Going down needs a sustained bad spell, and coming back a longer
 * good one that grows each time it fails, so the picture doesn't flicker on and off.
 */
export type LinkQuality = "excellent" | "good" | "poor" | "lost" | "unknown";

export const POOR_FOR = 15_000;
export const GOOD_FOR = 30_000;
export const GOOD_FOR_MAX = 240_000;
/** Dropping again this soon after coming back doubles the next wait. */
export const RELAPSE = 120_000;

export interface Fallback {
  audioOnly: boolean;
  /** When the current run of bad (or, once down, good) readings began. */
  since: number | null;
  /** How long it must stay good before video comes back. */
  wait: number;
  resumedAt: number | null;
}

export const NO_FALLBACK: Fallback = { audioOnly: false, since: null, wait: GOOD_FOR, resumedAt: null };

export function nextFallback(s: Fallback, quality: LinkQuality, now: number): Fallback {
  if (quality === "unknown") return s;
  const bad = quality === "poor" || quality === "lost";
  // Only a run in the direction of a change counts.
  if (bad === s.audioOnly) return s.since === null ? s : { ...s, since: null };
  if (s.since === null) return { ...s, since: now };
  if (!s.audioOnly) {
    if (now - s.since < POOR_FOR) return s;
    const relapse = s.resumedAt !== null && s.since - s.resumedAt < RELAPSE;
    return { ...s, audioOnly: true, since: null, wait: relapse ? Math.min(GOOD_FOR_MAX, s.wait * 2) : GOOD_FOR };
  }
  return now - s.since < s.wait ? s : { ...s, audioOnly: false, since: null, resumedAt: now };
}

/** The person asked for video back: they get it, and a new bad spell must last as long as the first. */
export const resumeNow = (s: Fallback, now: number): Fallback => ({ ...s, audioOnly: false, since: null, resumedAt: now });
