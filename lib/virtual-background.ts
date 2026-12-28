"use client";

import { useEffect, useState } from "react";
import { MaskRefiner, PACES, nextPace, startPace } from "@/lib/live/mask";

/**
 * Background effects for the teacher's camera in a live class (spec section 32):
 * blur, or replace the background with a picture. A small person-segmentation
 * model (MediaPipe selfie segmenter) runs in the browser; each camera frame is
 * redrawn on a canvas with the person over the new background, and the canvas
 * becomes the video that's shown (and, in production, published to the video
 * provider — LiveKit's track processors do the same job).
 */
export type BackgroundChoice =
  | { kind: "none" }
  | { kind: "blur"; strength: "light" | "strong" }
  | { kind: "image"; src: string; label: string };

export const NO_BACKGROUND: BackgroundChoice = { kind: "none" };

/** Pictures that come with the platform (public/backgrounds). */
export const PRESET_BACKGROUNDS: { src: string; label: string }[] = [
  { src: "/backgrounds/katon-classroom.webp", label: "Katon Classroom" },
  { src: "/backgrounds/classroom.svg", label: "Classroom" },
  { src: "/backgrounds/chalkboard.svg", label: "Chalkboard" },
  { src: "/backgrounds/library.svg", label: "Library" },
  { src: "/backgrounds/school-blue.svg", label: "School blue" },
  { src: "/backgrounds/plain-grey.svg", label: "Plain grey" },
];

/** Pictures drawn a second time for a phone held upright, where the sides of the wide one are cut off. */
const UPRIGHT: Record<string, string> = { "/backgrounds/katon-classroom.webp": "/backgrounds/katon-classroom-tall.webp" };

/** The version of a background picture that suits the camera's shape. */
export const pictureFor = (src: string, w: number, h: number) => (h > w && UPRIGHT[src]) || src;

const MEDIAPIPE_VERSION = "1.0.1";
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const MODELS = "https://storage.googleapis.com/mediapipe-models/image_segmenter";
/** Google's selfie model in its two shapes. The wide one does half the work on a wide picture. */
const MODEL = {
  wide: `${MODELS}/selfie_segmenter_landscape/float16/latest/selfie_segmenter_landscape.tflite`,
  square: `${MODELS}/selfie_segmenter/float16/latest/selfie_segmenter.tflite`,
};
type Shape = keyof typeof MODEL;

type Segmenter = { segmentForVideo: (v: HTMLCanvasElement, ts: number) => { confidenceMasks?: { width: number; height: number; getAsFloat32Array: () => Float32Array; close: () => void }[]; close?: () => void }; close: () => void };
const segmenters: Partial<Record<Shape, Promise<Segmenter>>> = {};
let inUse = 0;
let release: ReturnType<typeof setTimeout> | undefined;

/** Loads the segmentation model once per page (it's a few MB). */
function loadSegmenter(shape: Shape): Promise<Segmenter> {
  const loading = (segmenters[shape] ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks(WASM);
    const make = (delegate: "GPU" | "CPU") => ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL[shape], delegate }, runningMode: "VIDEO", outputConfidenceMasks: true, outputCategoryMask: false });
    try {
      return (await make("GPU")) as unknown as Segmenter;
    } catch {
      return (await make("CPU")) as unknown as Segmenter;
    }
  })());
  loading.catch(() => {
    if (segmenters[shape] === loading) delete segmenters[shape];
  });
  return loading;
}

/** Frees the models (and their share of the graphics card) once no camera has used one for a while. */
function releaseLater() {
  clearTimeout(release);
  release = setTimeout(() => {
    if (inUse > 0) return;
    for (const shape of Object.keys(segmenters) as Shape[]) {
      void segmenters[shape]?.then((s) => s.close()).catch(() => undefined);
      delete segmenters[shape];
    }
  }, 30_000);
}

/** Warms the model up (e.g. when the background picker opens). */
export const preloadBackgroundEffects = () => loadSegmenter("wide").then(() => true, () => false);

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Draws `img` to fill w×h, cropping to keep its shape: evenly, or only from the bottom with `keepTop`. */
function cover(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, w: number, h: number, keepTop: boolean) {
  const s = Math.max(w / img.width, h / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.drawImage(img, (w - dw) / 2, keepTop ? 0 : (h - dh) / 2, dw, dh);
}

/**
 * A clock that keeps going when the tab is hidden. Browsers stop drawing hidden pages, which used
 * to freeze the teacher's picture for the class whenever they looked at another tab.
 *
 * Each beat is asked for only once the last frame is done, and leaves the page at least half as
 * long as that frame took. A steady beat piles up on a slow device until no button answers.
 */
function clock(tick: () => void) {
  let worker: Worker | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ms = 0;
  let over = false;
  const next = (wait: number) => {
    if (over) return;
    if (worker) worker.postMessage(wait);
    else timer = setTimeout(run, wait);
  };
  const run = () => {
    const began = performance.now();
    try {
      tick();
    } finally {
      const spent = performance.now() - began;
      next(Math.max(ms - spent, spent / 2));
    }
  };
  try {
    const url = URL.createObjectURL(new Blob(["onmessage=(e)=>setTimeout(()=>postMessage(0),e.data)"], { type: "text/javascript" }));
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = run;
  } catch {
    worker = null;
  }
  return {
    /** Starts the clock, or changes its pace from the next beat. */
    every(pace: number) {
      const started = ms > 0;
      ms = pace;
      if (!started) next(ms);
    },
    stop() {
      over = true;
      worker?.terminate();
      clearTimeout(timer);
    },
  };
}

/**
 * Blurs by shrinking the picture and stretching it back in steps. Unlike a canvas `blur()` filter
 * it works in every browser (Safari ignores the filter, which left the room in plain sight) and
 * costs next to nothing.
 */
function blurrer(w: number, h: number) {
  const steps = [4, 8, 16, 32].map((by) => {
    const c = document.createElement("canvas");
    c.width = Math.max(2, Math.round(w / by));
    c.height = Math.max(2, Math.round(h / by));
    const x = c.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    return { c, x };
  });
  return (to: CanvasRenderingContext2D, from: CanvasImageSource, strength: "light" | "strong") => {
    const depth = strength === "strong" ? 4 : 2;
    let last = from;
    for (let i = 0; i < depth; i++) {
      const s = steps[i]!;
      s.x.drawImage(last, 0, 0, s.c.width, s.c.height);
      last = s.c;
    }
    for (let i = depth - 2; i >= 0; i--) {
      const s = steps[i]!;
      s.x.drawImage(last, 0, 0, s.c.width, s.c.height);
      last = s.c;
    }
    to.imageSmoothingQuality = "high";
    to.drawImage(last, 0, 0, w, h);
  };
}

/** The longer side of the picture sent is at most this with a background on. */
const LONGEST = 1280;

/** The size to draw a camera's picture at, keeping its shape. */
export function drawnSize(w: number, h: number) {
  const by = Math.min(1, LONGEST / Math.max(w, h));
  return { w: Math.round(w * by), h: Math.round(h * by) };
}

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, x: c.getContext("2d")! };
};

/** Everything that depends on the camera's shape. A phone that's turned gets a new one. */
function sceneFor(cameraW: number, cameraH: number) {
  const { w: W, h: H } = drawnSize(cameraW, cameraH);
  const shape: Shape = W > H ? "wide" : "square";
  // The camera's frame, then the person cut out of it with the mask. The camera is copied here once
  // a frame and everything else is drawn from the copy: each copy of a video is slow, and the mask
  // then always belongs to the very frame it cuts.
  const person = canvas(W, H);
  // The model works on a small picture whatever the camera's size, so it is given one: asking it
  // for a full-size mask only makes it stretch its small answer, and costs a slow read-back.
  const small = shape === "wide" ? canvas(256, 144) : canvas(Math.max(2, Math.round(256 * Math.min(1, W / H))), 256);
  const mask = canvas(small.c.width, small.c.height);
  return {
    cameraW,
    cameraH,
    W,
    H,
    shape,
    person,
    small,
    mask,
    alpha: mask.x.createImageData(mask.c.width, mask.c.height),
    opacity: new Uint8ClampedArray(mask.c.width * mask.c.height),
    refiner: new MaskRefiner(),
    blur: blurrer(W, H),
    /** Null until the model for this shape is ready. */
    segmenter: null as Segmenter | null,
    image: null as HTMLCanvasElement | null,
    /** Drawn once at the size it's shown: a vector picture is costly to draw again for every frame. */
    picture: async (c: Effect) => {
      if (c.kind !== "image") return null;
      const src = pictureFor(c.src, W, H);
      const p = canvas(W, H);
      cover(p.x, await loadImage(src), W, H, src !== c.src);
      return p.c;
    },
    // Canvases keep their memory until collected; hand it back now.
    free: () => {
      for (const k of [person, small, mask]) k.c.width = k.c.height = 0;
    },
  };
}
/** This many failed frames in a row means the effect is broken, not just late. */
const FAILURES = 15;

export type Effect = Exclude<BackgroundChoice, { kind: "none" }>;
export interface BackgroundRun {
  stream: MediaStream;
  /** Changes the background without touching the video, so the real room never shows in between. */
  change: (choice: Effect) => Promise<void>;
  /** What the effect costs now, for the connection details. */
  cost: () => { frameMs: number; fps: number };
  stop: () => void;
}

/**
 * Returns a new stream: the camera with the chosen background (and the
 * original microphone). Stop it to release the canvas and timers.
 *
 * The camera itself is never drawn uncut: until the model has found the person, and whenever it
 * fails, the whole picture is heavily blurred. `onTrouble` is told once if it keeps failing.
 */
export async function applyBackground(input: MediaStream, first: Effect, onTrouble?: () => void): Promise<BackgroundRun> {
  const track = input.getVideoTracks()[0];
  if (!track) throw new Error("No camera");
  let choice = first;
  inUse++;
  clearTimeout(release);

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = new MediaStream([track]);
  const letGo = () => {
    video.pause();
    video.srcObject = null;
    inUse--;
    releaseLater();
  };
  // The size comes from the picture itself: a phone's camera settings can name the wide size while it's held upright.
  const newScene = () => {
    const settings = track.getSettings();
    return sceneFor(video.videoWidth || settings.width || 1280, video.videoHeight || settings.height || 720);
  };
  /** Gets the picture and the model for a shape. A model already here stands in, a little less exact, until its own is loaded. */
  const prepare = async (s: ReturnType<typeof sceneFor>, standIn: Segmenter | null) => {
    const wanted = choice;
    const model = loadSegmenter(s.shape);
    const [image] = await Promise.all([s.picture(wanted), standIn ?? model]);
    if (choice === wanted) s.image = image;
    s.segmenter = standIn;
    s.segmenter = await (standIn ? model.catch(() => standIn) : model);
  };
  let scene: ReturnType<typeof sceneFor>;
  try {
    await video.play();
    scene = newScene();
    await prepare(scene, null);
  } catch (e) {
    letGo();
    throw e;
  }
  const out = canvas(scene.W, scene.H);

  let stopped = false;
  let lastFrame = -1;
  let failures = 0;
  let told = false;
  let pace = startPace(performance.now(), (navigator.hardwareConcurrency ?? 8) <= 2);
  const outTrack = out.c.captureStream(30).getVideoTracks()[0]!;

  const trouble = () => {
    if (told || stopped) return;
    told = true;
    onTrouble?.();
  };

  /** The phone was turned: start again at the new shape. The class sees a heavy blur until it's ready. */
  const turn = () => {
    const { segmenter, free } = scene;
    free();
    const s = (scene = newScene());
    out.c.width = s.W;
    out.c.height = s.H;
    prepare(s, segmenter).catch(() => s === scene && trouble());
  };

  const cutOut = (now: number, segmenter: Segmenter): boolean => {
    const { person, small, mask, alpha, opacity, refiner } = scene;
    small.x.drawImage(person.c, 0, 0, small.c.width, small.c.height);
    const result = segmenter.segmentForVideo(small.c, now);
    const m = result.confidenceMasks?.[0];
    const found = !!m && m.width === mask.c.width && m.height === mask.c.height;
    if (found) refiner.refine(m.getAsFloat32Array(), m.width, m.height, now, opacity);
    result.confidenceMasks?.forEach((x) => x.close());
    result.close?.();
    if (!found) return false;
    for (let i = 0; i < opacity.length; i++) alpha.data[i * 4 + 3] = opacity[i]!;
    mask.x.putImageData(alpha, 0, 0);
    return true;
  };

  const tick = () => {
    if (stopped) return;
    // Turning the camera off in class disables the source track; mirror it on the output.
    outTrack.enabled = track.enabled && track.readyState === "live";
    if (!outTrack.enabled || video.readyState < 2 || video.currentTime === lastFrame) return;
    lastFrame = video.currentTime;
    if (video.videoWidth && (video.videoWidth !== scene.cameraW || video.videoHeight !== scene.cameraH)) turn();
    const { W, H, person, mask, blur, segmenter } = scene;
    const began = performance.now();
    person.x.globalCompositeOperation = "copy";
    person.x.drawImage(video, 0, 0, W, H);
    if (!segmenter) return blur(out.x, person.c, "strong");
    let cut = false;
    try {
      cut = cutOut(began, segmenter);
    } catch {
      cut = false;
    }
    if (!cut) {
      // Better a blurred teacher than the room behind them.
      blur(out.x, person.c, "strong");
      if (++failures >= FAILURES) trouble();
      return;
    }
    failures = 0;
    // 1. The new background.
    if (choice.kind === "image" && scene.image) out.x.drawImage(scene.image, 0, 0);
    else blur(out.x, person.c, choice.kind === "blur" ? choice.strength : "strong");
    // 2. The person on top.
    person.x.globalCompositeOperation = "destination-in";
    person.x.imageSmoothingQuality = "high";
    person.x.drawImage(mask.c, 0, 0, W, H);
    out.x.drawImage(person.c, 0, 0);
    const next = nextPace(pace, performance.now() - began, began);
    if (next.step !== pace.step) beat.every(1000 / PACES[next.step]!);
    pace = next;
  };
  const beat = clock(tick);
  tick();
  beat.every(1000 / PACES[pace.step]!);

  return {
    stream: new MediaStream([outTrack, ...input.getAudioTracks()]),
    change: async (next) => {
      let s: typeof scene;
      let image: HTMLCanvasElement | null;
      do {
        s = scene;
        image = await s.picture(next);
      } while (s !== scene);
      s.image = image;
      choice = next;
    },
    cost: () => ({ frameMs: Math.round(pace.cost * 10) / 10, fps: PACES[pace.step]! }),
    stop: () => {
      if (stopped) return;
      stopped = true;
      beat.stop();
      outTrack.stop();
      scene.free();
      out.c.width = out.c.height = 0;
      letGo();
    },
  };
}

/** Said when a background can't be shown. The camera stays off: someone who hid their room didn't agree to show it. */
export const BACKGROUND_FAILED = "Background effects couldn't start on this device, so your camera is off. Choose None under Background to use it without one.";
export const BACKGROUND_STOPPED = "Background effects stopped working, so your camera was turned off. Turn it on again, or choose None under Background.";

/**
 * The stream to show for the local camera with a background applied, or the
 * camera itself for "none" — and an error message if effects couldn't start.
 */
export function useBackgroundStream(input: MediaStream | null, choice: BackgroundChoice): { stream: MediaStream | null; loading: boolean; error: string | null } {
  const [state, setState] = useState<{ key: string; stream: MediaStream | null; error: string | null }>({ key: "", stream: null, error: null });
  const key = input ? `${input.id}:${JSON.stringify(choice)}` : "";
  useEffect(() => {
    if (!input || choice.kind === "none") return;
    let live = true;
    let stop: (() => void) | null = null;
    applyBackground(input, choice).then(
      (r) => {
        if (!live) return r.stop();
        stop = r.stop;
        setState({ key, stream: r.stream, error: null });
      },
      () => live && setState({ key, stream: null, error: "Background effects couldn't start on this device. Your normal camera is shown." }),
    );
    return () => {
      live = false;
      stop?.();
    };
  }, [input, key]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` covers `choice`
  if (!input || choice.kind === "none") return { stream: input, loading: false, error: null };
  if (state.key !== key) return { stream: input, loading: true, error: null };
  return { stream: state.stream ?? input, loading: false, error: state.error };
}

// ---------------------------------------------------------------- remembering the choice

const STORE_KEY = (userId: string) => `katon360-classroom:background:${userId}`;

/** The teacher's last background, remembered in this browser. */
export function savedBackground(userId: string): BackgroundChoice {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY(userId)) ?? "null") as BackgroundChoice | null;
    return v && (v.kind === "none" || v.kind === "blur" || v.kind === "image") ? v : NO_BACKGROUND;
  } catch {
    return NO_BACKGROUND;
  }
}

export function saveBackground(userId: string, choice: BackgroundChoice) {
  try {
    localStorage.setItem(STORE_KEY(userId), JSON.stringify(choice));
  } catch {
    /* storage full or blocked: the choice just isn't remembered */
  }
}

/** An uploaded picture, shrunk to 1280 px wide JPEG so it can be remembered. */
export async function pictureFromFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const w = Math.min(1280, img.width);
    const h = Math.round((w * img.height) / img.width);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
