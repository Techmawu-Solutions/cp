import type { Track, TrackProcessor, VideoProcessorOptions } from "livekit-client";
import { applyBackground, type BackgroundRun, type Effect } from "@/lib/virtual-background";

/**
 * A camera background (spec section 32) as a LiveKit track processor: the
 * camera goes through the same segmentation as in the demo, and the room
 * publishes what comes out. LiveKit restarts it when the camera restarts.
 *
 * It must be on the camera before the camera is published (`setCameraEnabled`'s
 * `processor` option), or the class sees the real room while the model loads.
 */
export interface BackgroundProcessor extends TrackProcessor<Track.Kind.Video, VideoProcessorOptions> {
  /** Swaps the background in place. Setting a second processor instead would send the raw camera in between. */
  change: (choice: Effect) => Promise<void>;
  cost: () => { frameMs: number; fps: number } | null;
}

/** A slow connection may take a while to fetch the model; past this the person is told instead of left waiting. */
const START_WITHIN = 45_000;

export function backgroundProcessor(first: Effect, onTrouble: () => void): BackgroundProcessor {
  let choice = first;
  let run: BackgroundRun | null = null;
  const start = async (track: MediaStreamTrack) => {
    let late = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const starting = applyBackground(new MediaStream([track]), choice, onTrouble);
    void starting.then((r) => late && r.stop(), () => undefined);
    try {
      run = await Promise.race([
        starting,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            late = true;
            reject(new Error("The background took too long"));
          }, START_WITHIN);
        }),
      ]);
      processor.processedTrack = run.stream.getVideoTracks()[0];
    } catch (e) {
      // LiveKit drops the camera it just opened without closing it, which leaves its light on.
      track.stop();
      throw e;
    } finally {
      clearTimeout(timer);
    }
  };
  const end = () => {
    run?.stop();
    run = null;
    processor.processedTrack = undefined;
  };
  const processor: BackgroundProcessor = {
    name: "katon-background",
    init: ({ track }) => start(track),
    restart: async ({ track }) => {
      // The old picture, now stopped, stays in place until the new one is ready: with none, LiveKit
      // would take the raw camera if it needed the track in between.
      run?.stop();
      run = null;
      await start(track);
    },
    destroy: async () => end(),
    change: async (next) => {
      await run?.change(next);
      choice = next;
    },
    cost: () => run?.cost() ?? null,
  };
  return processor;
}
