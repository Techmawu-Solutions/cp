"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LocalVideoTrack, Participant, RemoteParticipant, RemoteTrack, RemoteTrackPublication, Room, RoomOptions, Track, TrackPublication, TrackPublishOptions, VideoCaptureOptions } from "livekit-client";
import { backgroundProcessor, type BackgroundProcessor } from "@/lib/live/background-processor";
import { NO_FALLBACK, nextFallback, resumeNow, type Fallback, type LinkQuality } from "@/lib/live/fallback";
import { CAMERA_PROFILES, LARGE_CLASS, SCREEN_PROFILES, SCREEN_SOUND_BITRATE, VOICE_BITRATE, deviceHints, outgoingProfile, pixelDensity, saveQuality, savedQuality, videoCap, type Layer, type ProfileKey, type QualityChoice, type VideoCap } from "@/lib/live/quality";
import { EarlyMessages } from "@/lib/live/ink";
import { link, received as receivedStats, sentLayers, type Link, type RawStat, type Received, type SentLayer } from "@/lib/live/stats";
import { BACKGROUND_FAILED, BACKGROUND_STOPPED, NO_BACKGROUND, type BackgroundChoice } from "@/lib/virtual-background";

/**
 * A live class's video room on LiveKit (cp spec sections 31 and 32, cpback
 * Phase 6b). The platform's server hands out the token; what someone may
 * publish is in it (and follows the host's controls while the class runs).
 * Chat, raised hands and reactions travel as data messages: they live only
 * as long as the class, as in the prototype.
 *
 * livekit-client is loaded only here, so the in-browser demo never loads it.
 */

export type Role = "host" | "member" | "observer";

export interface Person {
  identity: string;
  name: string;
  role: Role;
  isLocal: boolean;
  mic: boolean;
  camera: boolean;
  screen: boolean;
  speaking: boolean;
  hand: boolean;
  /** How their connection is doing, as the video room measures it. */
  link: LinkQuality;
  /** Publications to show: camera, screen and the screen's sound. */
  cameraPub?: TrackPublication;
  screenPub?: TrackPublication;
}

export interface ChatLine {
  id: string;
  from: string;
  name: string;
  text: string;
  at: number;
  announcement?: boolean;
  system?: boolean;
}

export interface Reaction {
  id: string;
  emoji: string;
  at: number;
}

export type Ending = "removed" | "ended" | "elsewhere" | "lost" | null;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function roleOf(p: Participant): Role {
  try {
    const r = (JSON.parse(p.metadata || "{}") as { role?: string }).role;
    return r === "host" || r === "observer" ? r : "member";
  } catch {
    return "member";
  }
}

/** Who sent a data message, as the room knows them (the role comes from the server's token). */
export interface Sender {
  identity: string;
  role: Role;
}

export type DataListener = (text: string, from: Sender) => void;

/** Topics carried on text streams as well as packets, for messages too big for one packet. */
const STREAM_TOPICS = ["stage", "stage-blob", "poll"];
/** LiveKit's reliable packets stay well under this; anything bigger goes as a text stream. */
const PACKET_LIMIT = 14_000;

export interface RoomChoice {
  mic: boolean;
  camera: boolean;
  /** The camera background to start with (spec section 32): the teacher's last one. */
  background?: BackgroundChoice;
  /** Nobody chose the camera themselves: in a large class it then starts off. */
  cameraByDefault?: boolean;
}

/** What the connection details show, and what "Copy details" copies. No names, tokens or addresses. */
export interface Diagnostics {
  at: string;
  role: Role;
  choice: QualityChoice;
  profile: ProfileKey;
  audioOnly: boolean;
  myLink: LinkQuality;
  link: Link | null;
  capture: { width: number; height: number; fps: number } | null;
  background: { frameMs: number; fps: number } | null;
  camera: SentLayer[];
  screen: SentLayer[];
  /** Everyone else's video that is arriving now, numbered instead of named. */
  incoming: ({ who: string; screen: boolean; shownAt: string } & Received)[];
}

/** What the camera is opened and sent at. LiveKit's congestion control can only go below this. */
function cameraOptions(LK: typeof import("livekit-client"), key: ProfileKey): { capture: VideoCaptureOptions; publish: TrackPublishOptions } {
  const p = CAMERA_PROFILES[key];
  return {
    capture: { resolution: { width: p.width, height: p.height, frameRate: p.fps } },
    publish: {
      simulcast: true,
      videoCodec: "vp8",
      videoEncoding: { maxBitrate: p.bitrate, maxFramerate: p.fps },
      videoSimulcastLayers: p.layers.map((l) => preset(LK, l)),
      // The SDK keeps the frame rate and lets the picture blur; a class would rather see clearly.
      degradationPreference: "balanced",
    },
  };
}
const preset = (LK: typeof import("livekit-client"), l: Layer) => new LK.VideoPreset(l.width, l.height, l.bitrate, l.fps);

function roomOptions(role: Role): RoomOptions {
  return {
    adaptiveStream: { pixelDensity: pixelDensity(window.devicePixelRatio) },
    dynacast: true,
    audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    publishDefaults: { dtx: true, red: true, audioPreset: { maxBitrate: role === "host" ? VOICE_BITRATE.host : VOICE_BITRATE.member, priority: "high" } },
  };
}

export function useLiveKitRoom(url: string | null, token: string | null, choice: RoomChoice, role: Role = "member") {
  const [conn, setConn] = useState<{ room: Room; LK: typeof import("livekit-client") } | null>(null);
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<"idle" | "connecting" | "connected" | "reconnecting" | "failed">(() => (url && token ? "connecting" : "idle"));
  const [ending, setEnding] = useState<Ending>(null);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [hands, setHands] = useState<Record<string, number>>({});
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Video quality (spec section 32): this browser's choice, and dropping to sound on a connection that stays poor.
  const [quality, setQualityState] = useState<QualityChoice>(savedQuality);
  const qualityRef = useRef(quality);
  const [fallback, setFallback] = useState<Fallback>(NO_FALLBACK);
  const fallbackRef = useRef(fallback);
  const [myLink, setMyLink] = useState<LinkQuality>("unknown");
  const myLinkRef = useRef<LinkQuality>("unknown");
  /** Another device in the same room is in this class: no sound and no microphone here, or the two howl. */
  const [nearby, setNearbyState] = useState(false);
  const nearbyRef = useRef(false);
  /** The camera is opening, or its background is loading. */
  const [cameraStarting, setCameraStarting] = useState(false);
  const cameraBusy = useRef(false);
  const profileRef = useRef<ProfileKey>("standard");
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const choiceRef = useRef(choice);
  // The camera background (spec section 32), put back on the camera whenever it starts.
  const backgroundRef = useRef<BackgroundChoice>(NO_BACKGROUND);
  /** What the published camera was started with; when it differs from what is wanted, the camera is published afresh. */
  const cameraIs = useRef<{ profile: ProfileKey; background: BackgroundProcessor | null } | null>(null);
  /** Takes the camera off the room and closes it, with its background. */
  const dropCamera = useCallback(async (room: Room, cameraSource: Track.Source) => {
    const track = room.localParticipant.getTrackPublication(cameraSource)?.track as LocalVideoTrack | undefined;
    if (track) await room.localParticipant.unpublishTrack(track, true).catch(() => undefined);
    cameraIs.current = null;
  }, []);
  /**
   * Turns the camera on at the quality and with the background chosen. The background is on it
   * before it is published, so the class never sees the room behind the teacher; if the
   * background can't start, the camera stays off.
   */
  const startCamera = useCallback(
    async (room: Room, LK: typeof import("livekit-client")): Promise<string | null> => {
      if (cameraBusy.current) return null;
      cameraBusy.current = true;
      setCameraStarting(true);
      const source = LK.Track.Source.Camera;
      let wanted = backgroundRef.current;
      const once = async () => {
        const profile = outgoingProfile(qualityRef.current.outgoing, role, deviceHints());
        const now = cameraIs.current;
        const published = room.localParticipant.getTrackPublication(source);
        if (published && now?.profile === profile && !!now.background === (wanted.kind !== "none")) {
          if (now.background && wanted.kind !== "none") await now.background.change(wanted);
          await room.localParticipant.setCameraEnabled(true);
          return;
        }
        await dropCamera(room, source);
        const processor =
          wanted.kind === "none"
            ? null
            : backgroundProcessor(wanted, () => {
                void dropCamera(room, source).then(bump);
                setError(BACKGROUND_STOPPED);
              });
        const { capture, publish } = cameraOptions(LK, profile);
        await room.localParticipant.setCameraEnabled(true, processor ? { ...capture, processor } : capture, publish);
        cameraIs.current = { profile, background: processor };
        profileRef.current = profile;
      };
      try {
        await once();
        // Something else was picked while the camera was opening.
        while (wanted !== backgroundRef.current || cameraIs.current?.profile !== outgoingProfile(qualityRef.current.outgoing, role, deviceHints())) {
          wanted = backgroundRef.current;
          await once();
        }
        // The person left meanwhile: don't leave the camera's light on.
        if (room.state === "disconnected") await dropCamera(room, source);
        return null;
      } catch (e) {
        await dropCamera(room, source);
        const refusedCamera = e instanceof Error && ["NotAllowedError", "NotFoundError", "NotReadableError", "OverconstrainedError"].includes(e.name);
        return wanted.kind !== "none" && !refusedCamera ? BACKGROUND_FAILED : "Your camera couldn't start. Check the browser's permission.";
      } finally {
        cameraBusy.current = false;
        setCameraStarting(false);
        bump();
      }
    },
    [bump, dropCamera, role],
  );
  // Other parts of the class (the stage, polls) listen for their own topics.
  const listeners = useRef(new Map<string, Set<DataListener>>());
  const dispatch = useCallback((topic: string, text: string, from: Sender) => listeners.current.get(topic)?.forEach((fn) => fn(text, from)), []);
  // Sends go out one after another, so a big message sent as a text stream can't be overtaken by a later small one.
  const sending = useRef<Promise<void>>(Promise.resolve());
  const handsRef = useRef(hands);
  useEffect(() => {
    handsRef.current = hands;
  }, [hands]);

  useEffect(() => {
    if (!url || !token) return;
    let alive = true;
    let current: Room | null = null;
    let connected = false;
    const badLinks = new Set<string>();
    const early = new EarlyMessages();
    (async () => {
      const LK = await import("livekit-client");
      if (!alive) return;
      const r = new LK.Room(roomOptions(role));
      current = r;
      setConn({ room: r, LK });
      const E = LK.RoomEvent;
      for (const ev of [E.ParticipantConnected, E.ParticipantDisconnected, E.TrackSubscribed, E.TrackUnsubscribed, E.TrackMuted, E.TrackUnmuted, E.LocalTrackPublished, E.LocalTrackUnpublished, E.ActiveSpeakersChanged, E.ParticipantPermissionsChanged, E.ParticipantMetadataChanged, E.TrackPublished, E.TrackUnpublished]) r.on(ev, bump);
      r.on(E.ConnectionStateChanged, (s) => {
        setState(s === LK.ConnectionState.Connected ? "connected" : s === LK.ConnectionState.Reconnecting || s === LK.ConnectionState.SignalReconnecting ? "reconnecting" : s === LK.ConnectionState.Connecting ? "connecting" : "idle");
        bump();
      });
      r.on(E.ConnectionQualityChanged, (q, p) => {
        if (p.isLocal) {
          myLinkRef.current = q as LinkQuality;
          setMyLink(q as LinkQuality);
        }
        // Readings come often in a big class; only the ones a tile shows redraw the room.
        const bad = q === LK.ConnectionQuality.Poor || q === LK.ConnectionQuality.Lost;
        if (bad === badLinks.has(p.identity)) return;
        if (bad) badLinks.add(p.identity);
        else badLinks.delete(p.identity);
        bump();
      });
      r.on(E.AudioPlaybackStatusChanged, () => setAudioBlocked(!r.canPlaybackAudio));
      r.on(E.Disconnected, (reason) => {
        // A first connection that fails is "failed", below, not a lost one.
        if (!alive || !connected) return;
        const R = LK.DisconnectReason;
        setEnding(reason === R.PARTICIPANT_REMOVED ? "removed" : reason === R.ROOM_DELETED ? "ended" : reason === R.DUPLICATE_IDENTITY ? "elsewhere" : reason === R.CLIENT_INITIATED ? null : "lost");
        bump();
      });
      // Someone new learns who already has a hand up.
      r.on(E.ParticipantConnected, (p) => {
        const mine = r.localParticipant.identity;
        if (handsRef.current[mine]) void r.localParticipant.publishData(encoder.encode(JSON.stringify({ up: true })), { reliable: true, topic: "hand", destinationIdentities: [p.identity] });
      });
      r.on(E.ParticipantDisconnected, (p) =>
        setHands((h) => {
          if (!(p.identity in h)) return h;
          const next = { ...h };
          delete next[p.identity];
          return next;
        }),
      );
      for (const topic of STREAM_TOPICS)
        r.registerTextStreamHandler(topic, async (reader, info) => {
          const text = await reader.readAll();
          const deliver = () => {
            const p = r.remoteParticipants.get(info.identity);
            if (p) dispatch(topic, text, { identity: p.identity, role: roleOf(p) });
          };
          if (r.remoteParticipants.has(info.identity)) deliver();
          else early.hold(info.identity, deliver);
        });
      const received = (payload: Uint8Array, from: RemoteParticipant, topic?: string) => {
        if (topic && listeners.current.has(topic)) {
          dispatch(topic, decoder.decode(payload), { identity: from.identity, role: roleOf(from) });
          return;
        }
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(decoder.decode(payload)) as Record<string, unknown>;
        } catch {
          return;
        }
        if (topic === "chat" && typeof msg.text === "string") {
          // Only the host's announcements stand out.
          const announcement = msg.announcement === true && roleOf(from) === "host";
          setChat((c) => [...c.slice(-300), { id: `${from.identity}-${Date.now()}-${Math.random()}`, from: from.identity, name: from.name || "", text: msg.text as string, at: Date.now(), announcement }]);
        } else if (topic === "hand") {
          const who = typeof msg.who === "string" && roleOf(from) === "host" ? msg.who : from.identity;
          setHands((h) => {
            const next = { ...h };
            if (msg.up === true) next[who] = h[who] ?? Date.now();
            else if (msg.all === true && roleOf(from) === "host") return {};
            else delete next[who];
            return next;
          });
        } else if (topic === "reaction" && typeof msg.emoji === "string" && msg.emoji.length <= 8) {
          setReactions((list) => [...list.slice(-40), { id: `${Date.now()}-${Math.random()}`, emoji: msg.emoji as string, at: Date.now() }]);
        }
      };
      r.on(E.DataReceived, (payload, from, _kind, topic, _encryption, identity?: string) => {
        if (from) return received(payload, from, topic);
        if (!identity) return;
        early.hold(identity, () => {
          const p = r.remoteParticipants.get(identity);
          if (p) received(payload, p, topic);
        });
      });
      r.on(E.ParticipantConnected, (p) => early.arrived(p.identity));
      try {
        await r.connect(url, token);
        if (!alive) return void r.disconnect();
        connected = true;
        for (const identity of r.remoteParticipants.keys()) early.arrived(identity);
        setAudioBlocked(!r.canPlaybackAudio);
        const allowed = r.localParticipant.permissions;
        const sources = allowed?.canPublishSources ?? [];
        const may = (s: number) => !!allowed?.canPublish && (sources.length === 0 || sources.includes(s));
        const { mic, camera, background, cameraByDefault } = choiceRef.current;
        backgroundRef.current = background ?? NO_BACKGROUND;
        // TrackSource: 1 camera, 2 microphone.
        if (mic && !nearbyRef.current && may(2)) await r.localParticipant.setMicrophoneEnabled(true).catch(() => setError("Your microphone couldn't start. Check the browser's permission."));
        if (camera && may(1)) {
          if (cameraByDefault && role === "member" && r.remoteParticipants.size + 1 >= LARGE_CLASS) setNotice("This is a large class, so your camera is off. You can turn it on when you need it.");
          else {
            const failed = await startCamera(r, LK);
            if (failed && alive) setError(failed);
          }
        }
        bump();
      } catch {
        if (alive) setState("failed");
      }
    })();
    return () => {
      alive = false;
      void current?.disconnect();
      cameraIs.current = null;
      setConn(null);
    };
  }, [url, token, bump, dispatch, role, startCamera]);

  // Drops to sound only when the connection stays poor, and brings video back once it holds
  // (lib/live/fallback). Only while receiving is Automatic: a quality someone chose is theirs.
  const connected = state === "connected";
  useEffect(() => {
    if (!connected || quality.incoming !== "auto") return;
    const timer = setInterval(() => {
      const next = nextFallback(fallbackRef.current, myLinkRef.current, Date.now());
      if (next === fallbackRef.current) return;
      fallbackRef.current = next;
      setFallback(next);
    }, 2_500);
    return () => clearInterval(timer);
  }, [connected, quality.incoming]);
  const audioOnly = quality.incoming === "auto" && fallback.audioOnly;
  // A student's own camera rests too, leaving the upload to their voice. The teacher's stays: the class needs it.
  const restCamera = audioOnly && role === "member" && quality.outgoing === "auto";
  useEffect(() => {
    if (!conn || !restCamera) return;
    const { room, LK } = conn;
    const camera = () => room.localParticipant.getTrackPublication(LK.Track.Source.Camera)?.track as LocalVideoTrack | undefined;
    void camera()?.pauseUpstream().catch(() => undefined);
    return () => void camera()?.resumeUpstream().catch(() => undefined);
  }, [conn, restCamera]);

  // Reactions fade after a few seconds.
  useEffect(() => {
    if (!reactions.length) return;
    const t = setTimeout(() => setReactions((list) => list.filter((r) => Date.now() - r.at < 5000)), 1000);
    return () => clearTimeout(t);
  }, [reactions]);

  const r = conn?.room ?? null;
  const LK = conn?.LK ?? null;

  /** Listens for a topic's messages; returns the way to stop. */
  const listen = useCallback((topic: string, fn: DataListener) => {
    const set = listeners.current.get(topic) ?? new Set<DataListener>();
    set.add(fn);
    listeners.current.set(topic, set);
    return () => void set.delete(fn);
  }, []);
  /**
   * Sends a topic's message to everyone (or to `to`). Reliable messages keep their order; a
   * message too big for one packet goes as a text stream. `lossy` is for things like a pointer.
   */
  const publish = useCallback(
    (topic: string, text: string, opts: { to?: string[]; lossy?: boolean } = {}) => {
      const room = conn?.room;
      if (!room || room.state !== "connected") return Promise.resolve();
      const local = room.localParticipant;
      if (opts.lossy) return local.publishData(encoder.encode(text), { reliable: false, topic, destinationIdentities: opts.to }).catch(() => undefined);
      const next: Promise<void> = sending.current.then(async () => {
        try {
          if (text.length > PACKET_LIMIT) await local.sendText(text, { topic, destinationIdentities: opts.to });
          else await local.publishData(encoder.encode(text), { reliable: true, topic, destinationIdentities: opts.to });
        } catch {
          /* the room went away; nothing to send to */
        }
      });
      sending.current = next;
      return next;
    },
    [conn],
  );
  /**
   * Breakout rooms (spec section 32): who may receive this person's camera and sound. The
   * video service enforces it, so a group hears only itself. Staff observing always may; null lets everyone.
   */
  const limitTo = useCallback(
    (identities: string[] | null) => {
      const room = conn?.room;
      if (!room || room.state !== "connected") return;
      if (identities === null) return room.localParticipant.setTrackSubscriptionPermissions(true);
      const observers = [...room.remoteParticipants.values()].filter((p) => roleOf(p) === "observer").map((p) => p.identity);
      room.localParticipant.setTrackSubscriptionPermissions(false, [...new Set([...identities, ...observers])].map((participantIdentity) => ({ participantIdentity, allowAll: true })));
    },
    [conn],
  );
  const people: Person[] = [];
  const audio: { sid: string; identity: string; track: RemoteTrack }[] = [];
  if (r && LK) {
    for (const p of r.remoteParticipants.values())
      for (const pub of p.audioTrackPublications.values()) if (pub.track && !pub.isMuted) audio.push({ sid: pub.trackSid, identity: p.identity, track: pub.track });
    const speaking = new Set(r.activeSpeakers.map((p) => p.identity));
    const all: Participant[] = [r.localParticipant, ...r.remoteParticipants.values()];
    for (const p of all) {
      const role = roleOf(p);
      // Observers watch unseen; they never show as a tile, not even to themselves.
      if (role === "observer" && p !== r.localParticipant) continue;
      const cameraPub = p.getTrackPublication(LK.Track.Source.Camera);
      const screenPub = p.getTrackPublication(LK.Track.Source.ScreenShare);
      people.push({
        identity: p.identity,
        name: p.name || "",
        role,
        isLocal: p === r.localParticipant,
        mic: p.isMicrophoneEnabled,
        camera: !!cameraPub && !cameraPub.isMuted && !!cameraPub.track,
        screen: !!screenPub && !!screenPub.track,
        speaking: speaking.has(p.identity),
        hand: !!hands[p.identity],
        link: p.connectionQuality as LinkQuality,
        cameraPub,
        screenPub,
      });
    }
  }

  const perms = r?.localParticipant.permissions;
  const may = (source: number) => !!perms?.canPublish && ((perms.canPublishSources ?? []).length === 0 || (perms.canPublishSources ?? []).includes(source));
  const me = people.find((p) => p.isLocal);
  const camerasOn = people.filter((p) => p.camera && !p.isLocal).length;
  const send = (topic: string, body: Record<string, unknown>, to?: string[]) => r?.localParticipant.publishData(encoder.encode(JSON.stringify(body)), { reliable: true, topic, destinationIdentities: to });

  return {
    version,
    state,
    ending,
    error,
    clearError: () => setError(null),
    /** Something worth telling that isn't a failure. */
    notice,
    clearNotice: () => setNotice(null),
    cameraStarting,
    people,
    me,
    /** Everyone else's sound, to play. */
    tracks: { audio },
    chat,
    reactions,
    audioBlocked,
    /** TrackSource: 1 camera, 2 microphone, 3 screen. */
    can: { mic: may(2), camera: may(1), screen: may(3) },
    startAudio: async () => {
      await r?.startAudio();
      setAudioBlocked(!r?.canPlaybackAudio);
    },
    /** "Someone near me is in this class" (spec section 32, Audio). Turning it off brings the sound back; the microphone is left for the person to turn on. */
    nearby,
    setNearby: async (on: boolean) => {
      nearbyRef.current = on;
      setNearbyState(on);
      if (on) await r?.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
      bump();
    },
    toggleMic: async () => {
      if (!r) return;
      // Even one live microphone howls: it hears its own sound from the device beside it.
      if (nearbyRef.current && !r.localParticipant.isMicrophoneEnabled) return setNotice("Your microphone is off because someone near you is in this class. Press Turn sound back on first.");
      await r.localParticipant.setMicrophoneEnabled(!r.localParticipant.isMicrophoneEnabled).catch(() => setError("Your microphone couldn't start. Check the browser's permission."));
      bump();
    },
    toggleCamera: async () => {
      if (!r || !LK) return;
      if (r.localParticipant.isCameraEnabled) await r.localParticipant.setCameraEnabled(false).catch(() => undefined);
      else {
        const failed = await startCamera(r, LK);
        if (failed) setError(failed);
      }
      bump();
    },
    /** The camera background (spec section 32): kept for when the camera starts, applied now if it's on. */
    setBackground: async (choice: BackgroundChoice): Promise<string | null> => {
      backgroundRef.current = choice;
      if (!r || !LK || !r.localParticipant.isCameraEnabled) return null;
      return startCamera(r, LK);
    },
    /** Video quality (spec section 32): what this browser chose to send and receive. */
    quality,
    setQuality: async (next: QualityChoice) => {
      const resend = next.outgoing !== qualityRef.current.outgoing;
      qualityRef.current = next;
      setQualityState(next);
      saveQuality(next);
      if (next.incoming !== quality.incoming) {
        fallbackRef.current = NO_FALLBACK;
        setFallback(NO_FALLBACK);
      }
      if (!resend || !r || !LK || !r.localParticipant.isCameraEnabled) return;
      const failed = await startCamera(r, LK);
      if (failed) setError(failed);
    },
    myLink,
    /** The connection stayed poor, so only sound (and a shared screen) comes in. */
    audioOnly,
    showVideoAgain: () => {
      fallbackRef.current = resumeNow(fallbackRef.current, Date.now());
      setFallback(fallbackRef.current);
    },
    /** The most to ask for of one person's camera or screen, where it is shown now. */
    capFor: (p: Person, screen: boolean, main: boolean): VideoCap => (p.isLocal ? "high" : videoCap(quality.incoming, { main, screen, host: p.role === "host" }, camerasOn, audioOnly)),
    /** Two readings a little apart, so rates and losses are of now rather than of the whole class. */
    diagnose: async (): Promise<Diagnostics | null> => {
      if (!r || !LK) return null;
      const S = LK.Track.Source;
      const list = async (t?: Track) => [...((await t?.getRTCStatsReport()?.catch(() => undefined))?.values() ?? [])] as RawStat[];
      const cam = r.localParticipant.getTrackPublication(S.Camera)?.track as LocalVideoTrack | undefined;
      const shared = r.localParticipant.getTrackPublication(S.ScreenShare)?.track;
      const mic = r.localParticipant.getTrackPublication(S.Microphone)?.track;
      const videos = [...r.remoteParticipants.values()].flatMap((p, i) => [...p.videoTrackPublications.values()].filter((v) => v.track && v.track.attachedElements.length > 0).map((v) => ({ who: roleOf(p) === "host" ? "teacher" : `person ${i + 1}`, screen: v.source === S.ScreenShare, track: v.track! })));
      const all = [cam, shared, mic, ...videos.map((v) => v.track)];
      const first = await Promise.all(all.map(list));
      await new Promise((done) => setTimeout(done, 1500));
      const then = await Promise.all(all.map(list));
      const s = cam?.getSourceTrackSettings();
      return {
        at: new Date().toISOString(),
        role,
        choice: quality,
        profile: profileRef.current,
        audioOnly,
        myLink,
        link: then.map(link).find((l) => l !== null) ?? null,
        capture: s && r.localParticipant.isCameraEnabled ? { width: s.width ?? 0, height: s.height ?? 0, fps: Math.round(s.frameRate ?? 0) } : null,
        background: cameraIs.current?.background?.cost() ?? null,
        camera: sentLayers(first[0]!, then[0]!),
        screen: sentLayers(first[1]!, then[1]!),
        incoming: videos.flatMap((v, i) => {
          const got = receivedStats(first[i + 3]!, then[i + 3]!);
          const el = v.track.attachedElements[0];
          return got ? [{ who: v.who, screen: v.screen, shownAt: `${el?.clientWidth ?? 0}x${el?.clientHeight ?? 0}`, ...got }] : [];
        }),
      };
    },
    /** What the camera is sending now (with its background), for a preview. */
    cameraPreview: (): MediaStream | null => {
      const t = r && LK ? r.localParticipant.getTrackPublication(LK.Track.Source.Camera)?.track?.mediaStreamTrack : undefined;
      return t ? new MediaStream([t]) : null;
    },
    /** Shares a screen, window or tab with its sound where the browser allows it (spec section 32.1). */
    toggleScreen: async () => {
      if (!r || !LK) return;
      const p = SCREEN_PROFILES[outgoingProfile(quality.outgoing, role, deviceHints()) === "saver" ? "saver" : "normal"];
      await r.localParticipant
        .setScreenShareEnabled(
          !r.localParticipant.isScreenShareEnabled,
          { audio: true, systemAudio: "include", contentHint: "detail", resolution: { width: p.width, height: p.height, frameRate: p.fps } },
          { simulcast: p.layers.length > 0, screenShareEncoding: { maxBitrate: p.bitrate, maxFramerate: p.fps }, screenShareSimulcastLayers: p.layers.map((l) => preset(LK, l)), audioPreset: { maxBitrate: SCREEN_SOUND_BITRATE }, degradationPreference: "maintain-resolution" },
        )
        .catch(() => undefined);
      bump();
    },
    sendChat: async (text: string, announcement = false) => {
      if (!r || !text.trim()) return;
      await send("chat", { text: text.trim().slice(0, 2000), announcement });
      setChat((c) => [...c.slice(-300), { id: `me-${Date.now()}`, from: r.localParticipant.identity, name: r.localParticipant.name || "", text: text.trim().slice(0, 2000), at: Date.now(), announcement: announcement && me?.role === "host" }]);
    },
    setHand: async (up: boolean) => {
      if (!r) return;
      const mine = r.localParticipant.identity;
      setHands((h) => {
        const next = { ...h };
        if (up) next[mine] = Date.now();
        else delete next[mine];
        return next;
      });
      await send("hand", { up });
    },
    /** The host lowers one person's hand, or everyone's. */
    lowerHand: async (who?: string) => {
      if (who) {
        setHands((h) => {
          const next = { ...h };
          delete next[who];
          return next;
        });
        await send("hand", { up: false, who });
      } else {
        setHands({});
        await send("hand", { up: false, all: true });
      }
    },
    react: async (emoji: string) => {
      setReactions((list) => [...list.slice(-40), { id: `me-${Date.now()}`, emoji, at: Date.now() }]);
      await send("reaction", { emoji }, undefined);
    },
    hands,
    listen,
    publish,
    limitTo,
    /** The local person's identity once connected. */
    identity: r?.localParticipant.identity ?? null,
    leave: async () => {
      await r?.disconnect();
    },
  };
}

export type LiveKitRoom = ReturnType<typeof useLiveKitRoom>;

/** Plays a track in a video or audio element while it is shown. */
export function attachTrack(track: Track | RemoteTrack | undefined, el: HTMLMediaElement | null): (() => void) | undefined {
  if (!track || !el) return undefined;
  track.attach(el);
  return () => void track.detach(el);
}

/** The layer numbers LiveKit's `setVideoQuality` takes (its VideoQuality enum, not imported so the demo never loads the library). */
const LAYER = { low: 0, medium: 1, high: 2 } as const;
/** Asks for no more than this of someone else's video. Within it, the size it is shown at still decides. */
export function limitVideo(pub: TrackPublication | undefined, cap: VideoCap) {
  if (!pub || pub.isLocal || cap === "off" || !pub.track) return;
  (pub as RemoteTrackPublication).setVideoQuality(LAYER[cap]);
}
