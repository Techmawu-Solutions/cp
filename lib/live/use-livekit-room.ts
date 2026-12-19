"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LocalVideoTrack, Participant, RemoteTrack, Room, Track, TrackPublication } from "livekit-client";
import { backgroundProcessor } from "@/lib/live/background-processor";
import { NO_BACKGROUND, type BackgroundChoice } from "@/lib/virtual-background";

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
}

export function useLiveKitRoom(url: string | null, token: string | null, choice: RoomChoice) {
  const [conn, setConn] = useState<{ room: Room; LK: typeof import("livekit-client") } | null>(null);
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<"idle" | "connecting" | "connected" | "reconnecting" | "failed">(() => (url && token ? "connecting" : "idle"));
  const [ending, setEnding] = useState<Ending>(null);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [hands, setHands] = useState<Record<string, number>>({});
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const choiceRef = useRef(choice);
  // The camera background (spec section 32), put back on the camera whenever it starts.
  const backgroundRef = useRef<BackgroundChoice>(NO_BACKGROUND);
  /** Puts the chosen background on the published camera, or takes it off. Answers with what went wrong, if anything. */
  const applyBackground = useCallback(async (room: Room, cameraSource: Track.Source): Promise<string | null> => {
    const track = room.localParticipant.getTrackPublication(cameraSource)?.track as LocalVideoTrack | undefined;
    if (!track) return null;
    const choice = backgroundRef.current;
    try {
      if (choice.kind === "none") {
        if (track.getProcessor()) await track.stopProcessor();
      } else await track.setProcessor(backgroundProcessor(choice));
      return null;
    } catch {
      backgroundRef.current = NO_BACKGROUND;
      await track.stopProcessor().catch(() => undefined);
      return "Background effects couldn't start on this device. Your normal camera is shown.";
    }
  }, []);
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
    (async () => {
      const LK = await import("livekit-client");
      if (!alive) return;
      const r = new LK.Room({ adaptiveStream: true, dynacast: true });
      current = r;
      setConn({ room: r, LK });
      const E = LK.RoomEvent;
      for (const ev of [E.ParticipantConnected, E.ParticipantDisconnected, E.TrackSubscribed, E.TrackUnsubscribed, E.TrackMuted, E.TrackUnmuted, E.LocalTrackPublished, E.LocalTrackUnpublished, E.ActiveSpeakersChanged, E.ParticipantPermissionsChanged, E.ParticipantMetadataChanged, E.TrackPublished, E.TrackUnpublished]) r.on(ev, bump);
      r.on(E.ConnectionStateChanged, (s) => {
        setState(s === LK.ConnectionState.Connected ? "connected" : s === LK.ConnectionState.Reconnecting || s === LK.ConnectionState.SignalReconnecting ? "reconnecting" : s === LK.ConnectionState.Connecting ? "connecting" : "idle");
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
          const p = r.remoteParticipants.get(info.identity);
          if (p) dispatch(topic, text, { identity: p.identity, role: roleOf(p) });
        });
      r.on(E.DataReceived, (payload, from, _kind, topic) => {
        if (!from) return;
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
      });
      try {
        await r.connect(url, token);
        if (!alive) return void r.disconnect();
        connected = true;
        setAudioBlocked(!r.canPlaybackAudio);
        const allowed = r.localParticipant.permissions;
        const sources = allowed?.canPublishSources ?? [];
        const may = (s: number) => !!allowed?.canPublish && (sources.length === 0 || sources.includes(s));
        const { mic, camera, background } = choiceRef.current;
        backgroundRef.current = background ?? NO_BACKGROUND;
        // TrackSource: 1 camera, 2 microphone.
        if (mic && may(2)) await r.localParticipant.setMicrophoneEnabled(true).catch(() => setError("Your microphone couldn't start. Check the browser's permission."));
        if (camera && may(1)) {
          await r.localParticipant.setCameraEnabled(true).catch(() => setError("Your camera couldn't start. Check the browser's permission."));
          if (backgroundRef.current.kind !== "none") {
            const failed = await applyBackground(r, LK.Track.Source.Camera);
            if (failed) setError(failed);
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
      setConn(null);
    };
  }, [url, token, bump, dispatch, applyBackground]);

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
        cameraPub,
        screenPub,
      });
    }
  }

  const perms = r?.localParticipant.permissions;
  const may = (source: number) => !!perms?.canPublish && ((perms.canPublishSources ?? []).length === 0 || (perms.canPublishSources ?? []).includes(source));
  const me = people.find((p) => p.isLocal);
  const send = (topic: string, body: Record<string, unknown>, to?: string[]) => r?.localParticipant.publishData(encoder.encode(JSON.stringify(body)), { reliable: true, topic, destinationIdentities: to });

  return {
    version,
    state,
    ending,
    error,
    clearError: () => setError(null),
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
    toggleMic: async () => {
      if (!r) return;
      await r.localParticipant.setMicrophoneEnabled(!r.localParticipant.isMicrophoneEnabled).catch(() => setError("Your microphone couldn't start. Check the browser's permission."));
      bump();
    },
    toggleCamera: async () => {
      if (!r) return;
      await r.localParticipant.setCameraEnabled(!r.localParticipant.isCameraEnabled).catch(() => setError("Your camera couldn't start. Check the browser's permission."));
      // A camera started for the first time has no background yet.
      const cam = r.localParticipant.getTrackPublication(LK!.Track.Source.Camera)?.track as LocalVideoTrack | undefined;
      if (cam && !cam.getProcessor() && backgroundRef.current.kind !== "none") {
        const failed = await applyBackground(r, LK!.Track.Source.Camera);
        if (failed) setError(failed);
      }
      bump();
    },
    /** The camera background (spec section 32): kept for when the camera starts, applied now if it's on. */
    setBackground: async (choice: BackgroundChoice): Promise<string | null> => {
      backgroundRef.current = choice;
      if (!r || !LK) return null;
      const failed = await applyBackground(r, LK.Track.Source.Camera);
      bump();
      return failed;
    },
    /** What the camera is sending now (with its background), for a preview. */
    cameraPreview: (): MediaStream | null => {
      const t = r && LK ? r.localParticipant.getTrackPublication(LK.Track.Source.Camera)?.track?.mediaStreamTrack : undefined;
      return t ? new MediaStream([t]) : null;
    },
    /** Shares a screen, window or tab with its sound where the browser allows it (spec section 32.1). */
    toggleScreen: async () => {
      if (!r) return;
      await r.localParticipant.setScreenShareEnabled(!r.localParticipant.isScreenShareEnabled, { audio: true, systemAudio: "include" }).catch(() => undefined);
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
