import type { Track, TrackProcessor, VideoProcessorOptions } from "livekit-client";
import { applyBackground, type BackgroundChoice } from "@/lib/virtual-background";

/**
 * A camera background (spec section 32) as a LiveKit track processor: the
 * camera goes through the same segmentation as in the demo, and the room
 * publishes what comes out. LiveKit restarts it when the camera restarts.
 */
export function backgroundProcessor(choice: Exclude<BackgroundChoice, { kind: "none" }>): TrackProcessor<Track.Kind.Video, VideoProcessorOptions> {
  let stop: (() => void) | null = null;
  const processor: TrackProcessor<Track.Kind.Video, VideoProcessorOptions> = {
    name: "katon-background",
    init: async ({ track }) => {
      const out = await applyBackground(new MediaStream([track]), choice);
      stop = out.stop;
      processor.processedTrack = out.stream.getVideoTracks()[0];
    },
    restart: async (opts) => {
      stop?.();
      stop = null;
      await processor.init(opts);
    },
    destroy: async () => {
      stop?.();
      stop = null;
      processor.processedTrack = undefined;
    },
  };
  return processor;
}
