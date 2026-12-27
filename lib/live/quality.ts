/**
 * Video quality in a live class (spec section 32, "Video quality and slow connections"): what a
 * camera and a shared screen are sent at, and how much of everyone else's video is asked for.
 * Only starting points and upper limits are set here. LiveKit's own congestion control still
 * lowers what is sent and received when the network can't carry it.
 *
 * Docs: docs/live-video.md.
 */

export type OutgoingQuality = "auto" | "saver" | "standard" | "hd" | "fullhd";
export type IncomingQuality = "auto" | "saver" | "standard" | "hd" | "audio";
export type ProfileKey = "saver" | "low" | "standard" | "hd" | "fullhd";
export type RoomRole = "host" | "member" | "observer";

export interface Layer {
  width: number;
  height: number;
  fps: number;
  /** Bits per second at most. */
  bitrate: number;
}
export interface CameraProfile extends Layer {
  /** The smaller copies sent beside the full picture (simulcast), smallest first. */
  layers: Layer[];
}

const SMALL: Layer = { width: 320, height: 180, fps: 15, bitrate: 150_000 };
const MIDDLE: Layer = { width: 640, height: 360, fps: 20, bitrate: 400_000 };

export const CAMERA_PROFILES: Record<ProfileKey, CameraProfile> = {
  saver: { ...SMALL, layers: [] },
  low: { width: 640, height: 360, fps: 15, bitrate: 400_000, layers: [SMALL] },
  standard: { width: 960, height: 540, fps: 20, bitrate: 600_000, layers: [SMALL, { ...MIDDLE, bitrate: 300_000 }] },
  hd: { width: 1280, height: 720, fps: 25, bitrate: 1_200_000, layers: [SMALL, MIDDLE] },
  fullhd: { width: 1920, height: 1080, fps: 30, bitrate: 2_500_000, layers: [SMALL, { width: 960, height: 540, fps: 20, bitrate: 600_000 }] },
};

/** A shared screen keeps its resolution so text stays readable, and gives up frames instead. */
export const SCREEN_PROFILES: Record<"normal" | "saver", CameraProfile> = {
  normal: { width: 1920, height: 1080, fps: 15, bitrate: 2_000_000, layers: [{ width: 1280, height: 720, fps: 5, bitrate: 500_000 }] },
  saver: { width: 1280, height: 720, fps: 5, bitrate: 600_000, layers: [] },
};

/** Speech, in bits per second. The microphone comes before any video. */
export const VOICE_BITRATE = { host: 32_000, member: 24_000 } as const;
/** A shared screen's own sound can be music. */
export const SCREEN_SOUND_BITRATE = 48_000;

/** From this many people in the room, a student who didn't choose comes in with the camera off. */
export const LARGE_CLASS = 25;

/** What the browser says about the device and its connection. Every field can be missing (Safari and Firefox say little). */
export interface DeviceHints {
  saveData?: boolean;
  effectiveType?: string;
  cores?: number;
  memory?: number;
}

export function deviceHints(): DeviceHints {
  if (typeof navigator === "undefined") return {};
  const n = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
  return { saveData: n.connection?.saveData, effectiveType: n.connection?.effectiveType, cores: n.hardwareConcurrency, memory: n.deviceMemory };
}

const isProfile = (v: string | undefined): v is ProfileKey => !!v && v in CAMERA_PROFILES;
/** The most "Automatic" sends, for each role. A build can change them (docs/live-video.md). */
export const AUTO_CEILING: Record<"host" | "member", ProfileKey> = {
  host: isProfile(process.env.NEXT_PUBLIC_LIVE_TEACHER_QUALITY) ? process.env.NEXT_PUBLIC_LIVE_TEACHER_QUALITY : "hd",
  member: isProfile(process.env.NEXT_PUBLIC_LIVE_STUDENT_QUALITY) ? process.env.NEXT_PUBLIC_LIVE_STUDENT_QUALITY : "standard",
};

const ORDER: ProfileKey[] = ["saver", "low", "standard", "hd", "fullhd"];
const lower = (a: ProfileKey, b: ProfileKey) => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b);

/** The camera profile to publish with. "Automatic" starts from the role and comes down for a slow connection or a weak device. */
export function outgoingProfile(choice: OutgoingQuality, role: RoomRole, hints: DeviceHints = {}, ceiling = AUTO_CEILING): ProfileKey {
  if (choice !== "auto") return choice;
  const top = role === "host" ? ceiling.host : ceiling.member;
  if (hints.saveData || hints.effectiveType === "slow-2g" || hints.effectiveType === "2g") return lower(top, role === "host" ? "low" : "saver");
  if (hints.effectiveType === "3g" || (hints.cores ?? 8) <= 2 || (hints.memory ?? 8) <= 2) return lower(top, "low");
  if ((hints.cores ?? 8) <= 4 && (hints.memory ?? 8) <= 4) return lower(top, "standard");
  return top;
}

/** How much of someone else's video to ask for: up to a layer, or none (their initials show instead). */
export type VideoCap = "high" | "medium" | "low" | "off";

/**
 * The most this viewer asks for of one video. Within it, the video room still picks the layer
 * that fits the size it is shown at. `videos` is how many cameras are on in the room.
 */
export function videoCap(choice: IncomingQuality, video: { main: boolean; screen: boolean; host: boolean }, videos: number, audioOnly = false): VideoCap {
  if (choice === "audio") return "off";
  // The connection can't carry the cameras: what the class is looking at stays, if it's a screen.
  if (audioOnly) return video.screen ? "low" : "off";
  if (video.screen) return choice === "saver" ? "low" : "high";
  if (choice === "saver") return video.main || video.host ? "low" : "off";
  if (video.main) return choice === "standard" ? "medium" : "high";
  if (choice === "hd") return "high";
  if (choice === "standard") return "low";
  return videos <= 4 ? "high" : videos <= 9 ? "medium" : "low";
}

/**
 * Screen pixels per page pixel to ask for. LiveKit's default counts most laptops as 1 even when
 * Windows is set to 125% or 150%, which stretches a small layer over a bigger tile.
 */
export const pixelDensity = (ratio: number) => Math.min(2, Math.max(1, ratio || 1));

/** Gallery columns that fill the screen: a class of two gets two big tiles, not two small ones. */
export function galleryColumns(people: number): string {
  if (people <= 1) return "grid-cols-1";
  if (people <= 4) return "grid-cols-1 sm:grid-cols-2";
  if (people <= 9) return "grid-cols-2 md:grid-cols-3";
  return "grid-cols-2 md:grid-cols-3 xl:grid-cols-4";
}

// ---------------------------------------------------------------- remembering the choice

export interface QualityChoice {
  outgoing: OutgoingQuality;
  incoming: IncomingQuality;
}
export const DEFAULT_QUALITY: QualityChoice = { outgoing: "auto", incoming: "auto" };
/** Kept per browser, not per person: it belongs to the device and its connection. */
const STORE_KEY = "katon360-classroom:video-quality";

export function readQuality(raw: string | null): QualityChoice {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<QualityChoice> | null;
    return {
      outgoing: v?.outgoing && ["auto", "saver", "standard", "hd", "fullhd"].includes(v.outgoing) ? v.outgoing : "auto",
      incoming: v?.incoming && ["auto", "saver", "standard", "hd", "audio"].includes(v.incoming) ? v.incoming : "auto",
    };
  } catch {
    return DEFAULT_QUALITY;
  }
}
export function savedQuality(): QualityChoice {
  try {
    return readQuality(localStorage.getItem(STORE_KEY));
  } catch {
    return DEFAULT_QUALITY;
  }
}
export function saveQuality(choice: QualityChoice) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(choice));
  } catch {
    /* storage blocked: the choice just isn't remembered */
  }
}
