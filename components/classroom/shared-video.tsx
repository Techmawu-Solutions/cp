"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Captions, Clapperboard, Pause, Play, RotateCcw, RotateCw, Square, Volume2, VolumeX } from "lucide-react";
import { VideoSurface } from "@/components/interactive-video/video-surface";
import type { PlayerEngine } from "@/lib/interactive-video/player";
import { toast } from "sonner";
import { expectedPosition, fmtClock, outOfStep, videoAt, type SharedVideo } from "@/lib/shared-video";
import { cn } from "@/lib/utils";

/** How often students' players are checked against the teacher's, and how often the teacher's position is sent. */
const CHECK_MS = 1500;
const HEARTBEAT_MS = 5000;

/**
 * A video played for the whole class (spec section 32.3). Every screen plays
 * it from its source; the teacher's play, pause and seek are sent to the
 * class, and students' players follow them, catching up when they drift.
 * Captions the teacher turns on show on every screen. Students can change only
 * their own volume and captions.
 */
export function SharedVideoStage({ video, isHost, silent, onChange, onStop }: { video: SharedVideo; isHost: boolean; /** No sound on this device, whatever the volume. */ silent?: boolean; onChange?: (v: SharedVideo) => void; onStop?: () => void }) {
  const asset = useMemo(() => ({ provider: video.provider, url: video.url, providerRef: video.ref, title: video.title }), [video.provider, video.url, video.ref, video.title]);
  const [engine, setEngine] = useState<PlayerEngine | null>(null);
  const [ready, setReady] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  // A student's own choice of captions; until they make one, the teacher's.
  const [ownCaptions, setOwnCaptions] = useState<boolean | null>(null);
  const [hasCaptions, setHasCaptions] = useState(true);
  const captions = ownCaptions ?? !!video.captions;
  const [scrub, setScrub] = useState<number | null>(null);
  const videoRef = useRef(video);
  const tries = useRef(0);
  useEffect(() => {
    videoRef.current = video;
  });
  const onEngine = useCallback((e: PlayerEngine | null) => {
    setEngine(e);
    setReady(false);
    setHasCaptions(true);
    setError(null);
  }, []);
  // The first frame starts where the class is now (a late joiner starts part-way through).
  const [startAt] = useState(() => expectedPosition(video));

  // Puts this player where the class is: position, then playing or paused.
  const align = useCallback(() => {
    const e = engine;
    if (!e || !ready) return;
    const v = videoRef.current;
    const length = e.duration();
    const want = expectedPosition(v);
    const atEnd = length > 0 && want >= length - 0.5;
    if (outOfStep(e.currentTime(), want) && !atEnd) e.seek(want);
    if (v.playing && !atEnd && e.paused()) {
      // Browsers can refuse to start a video with sound until the person has tapped the page.
      if (tries.current >= 2) setBlocked(true);
      tries.current++;
      e.play();
    } else if ((!v.playing || atEnd) && !e.paused()) e.pause();
    else {
      tries.current = 0;
      setBlocked(false);
    }
  }, [engine, ready]);

  useEffect(() => {
    if (!engine) return;
    return engine.subscribe((ev) => {
      if (ev.type === "ready") {
        setReady(true);
        setDuration(ev.duration);
      } else if (ev.type === "captions") setHasCaptions(ev.available);
      else if (ev.type === "time") setTime(ev.time);
      else if (ev.type === "play") {
        tries.current = 0;
        setBlocked(false);
        setDuration(engine.duration());
      } else if (ev.type === "ended" && isHost) onChange?.(videoAt(videoRef.current, engine.duration(), false));
      else if (ev.type === "error") setError(ev.message);
    });
  }, [engine, isHost, onChange]);

  // Follow every change from the teacher at once, and check again every moment in case of buffering.
  useEffect(() => {
    align();
  }, [align, video]);
  useEffect(() => {
    const t = setInterval(align, CHECK_MS);
    return () => clearInterval(t);
  }, [align]);
  // The teacher's player is the clock: its real position is sent now and then, so a pause to buffer doesn't leave students ahead.
  useEffect(() => {
    if (!isHost || !engine || !ready || !video.playing) return;
    const t = setInterval(() => !engine.paused() && onChange?.(videoAt(videoRef.current, engine.currentTime(), true)), HEARTBEAT_MS);
    return () => clearInterval(t);
  }, [isHost, engine, ready, video.playing, onChange]);

  useEffect(() => {
    engine?.setMuted(muted || !!silent);
  }, [engine, muted, silent, ready]);
  useEffect(() => {
    engine?.setVolume(volume);
  }, [engine, volume, ready]);
  useEffect(() => {
    engine?.setCaptions?.(captions);
  }, [engine, captions, ready]);
  const toggleCaptions = () => {
    if (!hasCaptions) toast.message("This video has no captions.");
    else if (isHost) onChange?.({ ...videoAt(video, engine ? engine.currentTime() : expectedPosition(video), video.playing), captions: !captions });
    else setOwnCaptions(!captions);
  };
  const captionsLabel = isHost ? (captions ? "Turn off captions for everyone" : "Turn on captions for everyone") : captions ? "Turn off captions" : "Turn on captions";

  // ------------------------------------------------------------ teacher controls
  const setPlaying = (playing: boolean) => {
    if (!engine) return;
    const length = engine.duration();
    // Play at the end starts again from the beginning.
    const from = playing && length > 0 && engine.currentTime() >= length - 0.5 ? 0 : engine.currentTime();
    if (from !== engine.currentTime()) engine.seek(from);
    if (playing) engine.play();
    else engine.pause();
    onChange?.(videoAt(video, from, playing));
  };
  const seek = (to: number) => {
    if (!engine) return;
    const target = Math.max(0, Math.min(to, engine.duration() || to));
    engine.seek(target);
    setTime(target);
    onChange?.(videoAt(video, target, video.playing));
  };
  const commitScrub = () => {
    if (scrub == null) return;
    seek(scrub);
    setScrub(null);
  };

  const shown = scrub ?? time;
  const btn = "rounded-md p-1.5 text-white hover:bg-white/15 disabled:opacity-40";

  return (
    <div className="flex size-full flex-col bg-black">
      <div className="relative flex min-h-0 flex-1" style={{ containerType: "size" }}>
        <div className="relative m-auto shrink-0" style={{ width: "min(100cqw, calc(100cqh * 16 / 9))", aspectRatio: "16 / 9" }}>
          <VideoSurface asset={asset} startAt={startAt} onEngine={onEngine} protect={!isHost} />
          {/* Clicks never reach the provider's player: students can't pause it, and the teacher's click is a play/pause sent to everyone. */}
          <div className={cn("absolute inset-0", isHost && "cursor-pointer")} onClick={isHost ? () => setPlaying(!video.playing) : undefined} aria-hidden />
          {blocked && !error && (
            <button type="button" onClick={() => (tries.current = 0, setBlocked(false), align(), engine?.play())} className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-white">
              <span className="flex size-16 items-center justify-center rounded-full bg-white/90 text-slate-900">
                <Play className="size-8" />
              </span>
              <span className="text-sm font-medium">{isHost ? "Click to start the video" : "Tap to watch with the class"}</span>
            </button>
          )}
          {error && (
            <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/90 p-6 text-center text-white">
              <AlertTriangle className="size-8 text-amber-400" />
              <p className="max-w-md text-sm">{error}</p>
              {isHost && onStop && (
                <button type="button" onClick={onStop} className="rounded-md bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25">
                  Close the video
                </button>
              )}
            </div>
          )}
        </div>
        <span className="pointer-events-none absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-md bg-black/60 px-2 py-1 text-xs text-white">
          <Clapperboard className="size-3.5 shrink-0" />
          <span className="truncate">{isHost ? "Playing for everyone" : "Video from the teacher"}</span>
          <span className="truncate text-white/70" data-no-translate>
            · {video.title}
          </span>
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1 bg-slate-950/90 px-2 py-1.5 text-xs text-white sm:gap-2">
        {isHost ? (
          <>
            <button type="button" onClick={() => setPlaying(!video.playing)} disabled={!ready} className={btn} aria-label={video.playing ? "Pause for everyone" : "Play for everyone"} title={video.playing ? "Pause for everyone" : "Play for everyone"}>
              {video.playing ? <Pause className="size-4" /> : <Play className="size-4" />}
            </button>
            <button type="button" onClick={() => seek(time - 10)} disabled={!ready} className={cn(btn, "max-sm:hidden")} aria-label="Back 10 seconds" title="Back 10 seconds">
              <RotateCcw className="size-4" />
            </button>
            <button type="button" onClick={() => seek(time + 10)} disabled={!ready} className={cn(btn, "max-sm:hidden")} aria-label="Forward 10 seconds" title="Forward 10 seconds">
              <RotateCw className="size-4" />
            </button>
          </>
        ) : (
          <span className="flex items-center gap-1 px-1 text-white/80">{video.playing ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}<span className="max-sm:hidden">{video.playing ? "Playing" : "Paused by the teacher"}</span></span>
        )}
        <span className="shrink-0 tabular-nums text-white/80">{fmtClock(shown)}</span>
        {isHost ? (
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.floor(duration))}
            step={1}
            value={Math.min(shown, duration || shown)}
            disabled={!ready || !duration}
            onChange={(e) => setScrub(Number(e.target.value))}
            onPointerUp={commitScrub}
            onKeyUp={commitScrub}
            onBlur={commitScrub}
            className="min-w-0 flex-1 accent-red-500"
            aria-label="Position in the video"
            title="Move everyone to this point"
          />
        ) : (
          <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Position in the video" aria-valuemin={0} aria-valuemax={Math.floor(duration)} aria-valuenow={Math.floor(shown)}>
            <div className="h-full bg-red-500" style={{ width: `${duration ? Math.min(100, (shown / duration) * 100) : 0}%` }} />
          </div>
        )}
        <span className="shrink-0 tabular-nums text-white/60">{fmtClock(duration)}</span>
        <button type="button" onClick={toggleCaptions} disabled={!ready} aria-pressed={captions && hasCaptions} className={cn(btn, captions && hasCaptions && "bg-white/25", !hasCaptions && "opacity-40")} aria-label={captionsLabel} title={hasCaptions ? captionsLabel : "This video has no captions."}>
          <Captions className="size-4" />
        </button>
        <button type="button" onClick={() => setMuted(!muted)} className={btn} aria-label={muted ? "Unmute the video" : "Mute the video"} title={muted ? "Unmute (only on your screen)" : "Mute (only on your screen)"}>
          {muted || silent || volume === 0 ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
        <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} onChange={(e) => (setVolume(Number(e.target.value)), setMuted(false))} className="w-16 accent-white max-sm:hidden" aria-label="Video volume" title="Volume (only on your screen)" />
        {isHost && onStop && (
          <button type="button" onClick={onStop} className="flex shrink-0 items-center gap-1 rounded-md bg-red-600 px-2 py-1 font-medium hover:bg-red-500" title="Stop the video for everyone">
            <Square className="size-3.5" /> <span className="max-sm:hidden">Stop video</span>
          </button>
        )}
      </div>
    </div>
  );
}
