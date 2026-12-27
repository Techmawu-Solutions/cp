import { parseVideoUrl } from "@/lib/interactive-video/engine";
import type { VideoProvider } from "@/lib/types";

/**
 * A video the teacher plays for the whole class (spec section 32.3). Every
 * screen plays it from YouTube, Vimeo or the file's address itself; only the
 * teacher's play, pause and seek travel to the class, so it plays at full
 * quality with its own sound and no screen share.
 */
export interface SharedVideo {
  /** The link as the teacher gave it. */
  url: string;
  provider: VideoProvider;
  /** The YouTube or Vimeo video id. */
  ref?: string;
  title: string;
  playing: boolean;
  /** Seconds into the video at `at`. */
  position: number;
  /** When `position` was true (ISO time). */
  at: string;
  /** The teacher turned captions on for the class. A student can still choose their own. */
  captions?: boolean;
}

/** Students' players are put back in step when they drift further than this (seconds). */
export const DRIFT_SECONDS = 2;

/** Reads a YouTube, Vimeo or video file link; null when it isn't one. `start` comes from ?t= or ?start=. */
export function parseVideoLink(raw: string): { url: string; provider: VideoProvider; ref?: string; start: number } | null {
  const url = raw.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  const parsed = parseVideoUrl(url);
  if (!parsed) return null;
  let start = 0;
  try {
    const u = new URL(url);
    const t = u.searchParams.get("t") ?? u.searchParams.get("start") ?? /(?:^|&)t=([^&]+)/.exec(u.hash.slice(1))?.[1];
    if (t) start = toSeconds(t);
  } catch {
    /* parseVideoUrl accepted it, so it is a URL */
  }
  return { url, provider: parsed.provider, ref: parsed.providerRef, start };
}

/** "90", "90s", "1m30s", "1h2m3s" → seconds. */
function toSeconds(t: string): number {
  if (/^\d+(\.\d+)?$/.test(t)) return Math.floor(Number(t));
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

/** Where the class's video should be now. */
export function expectedPosition(v: Pick<SharedVideo, "playing" | "position" | "at">, now = Date.now()): number {
  return v.playing ? v.position + Math.max(0, now - Date.parse(v.at)) / 1000 : v.position;
}

/** A player this far from where it should be is moved there. */
export const outOfStep = (current: number, expected: number) => Math.abs(current - expected) > DRIFT_SECONDS;

/** A new shared video, playing from `start`. */
export function startVideo(link: NonNullable<ReturnType<typeof parseVideoLink>>, title: string, now = new Date()): SharedVideo {
  return { url: link.url, provider: link.provider, ref: link.ref, title, playing: true, position: link.start, at: now.toISOString() };
}

/** The same video, with the teacher's player now at `position`. */
export const videoAt = (v: SharedVideo, position: number, playing: boolean, now = new Date()): SharedVideo => ({ ...v, position: Math.max(0, position), playing, at: now.toISOString() });

/** A still picture for the video, where the provider has one without an API call. */
export const videoThumbnail = (provider: VideoProvider, ref?: string) => (provider === "youtube" && ref ? `https://i.ytimg.com/vi/${ref}/hqdefault.jpg` : undefined);

export function fmtClock(s: number): string {
  const t = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
