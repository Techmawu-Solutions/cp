"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { uid } from "@/lib/helpers";
import type { BoardPage, Stroke } from "@/lib/types";
import type { SharedVideo } from "@/lib/shared-video";
import { addInk } from "@/lib/live/ink";
import { mergedBoard, writerKey } from "@/lib/live/board-keeper";
import type { StageTransport } from "@/lib/live/stage-transport";
import type { Sender } from "@/lib/live/use-livekit-room";

// Whiteboard items and pages are stored with saved flip charts, so their types live in lib/types.
export type { BoardPage, Stroke, StrokeKind } from "@/lib/types";

/**
 * What the teacher puts on the class's main stage, kept in step for everyone
 * in the room (spec section 32): the whiteboard (every pen stroke, as it's drawn),
 * a presentation, a screen share or a video played for everyone — and back to
 * the teacher's video.
 *
 * In production these messages travel on the live video provider's data
 * channel (e.g. LiveKit data packets) and the screen share is a video track.
 * The prototype relays them between tabs of the same browser with a
 * BroadcastChannel — sign in as the teacher in one tab and a student in
 * another — and relays the screen share as a few still frames a second.
 * With no teacher tab open, a simulated teacher drives the stage.
 */

export type StageMode = "video" | "whiteboard" | "presentation" | "screen" | "media";


export type Drawers = "none" | "all" | string[];

export interface StageState {
  mode: StageMode;
  /** What was on the stage before the whiteboard opened, so closing the board goes back to it. */
  prevMode?: StageMode;
  presentation?: { title: string; body: string };
  /** The video the teacher is playing for the class (spec section 32.3): kept while the board is open over it. */
  media?: SharedVideo | null;
  /** Whiteboard pages, like a flip chart. `page` is the one the teacher is on. */
  pages: BoardPage[];
  page: number;
  /**
   * A pinned page stays on students' screens while the teacher works on other
   * pages privately; null means students follow the teacher's page.
   */
  pinned?: string | null;
  /** The saved flip chart this board was opened from or saved as, so saving again updates it. */
  chart?: { id: string; title: string } | null;
  /** Who besides the teacher may draw on the whiteboard. */
  drawers: Drawers;
  /** Class paused for a break (spec section 32): since when, and when the teacher expects to be back. */
  pause?: { since: string; until: string } | null;
  /** Breakout rooms, while they're open. */
  breakout?: Breakout | null;
}


/** The whiteboard page students see: the pinned page, or else the teacher's current page. */
export function visiblePageId(s: Pick<StageState, "pages" | "page" | "pinned">): string | undefined {
  return s.pinned && s.pages.some((p) => p.id === s.pinned) ? s.pinned : s.pages[s.page]?.id;
}

/**
 * What students are sent: only the page they can see has its content —
 * pages the teacher is preparing privately stay on the teacher's screen.
 */
export function forStudents(s: StageState): StageState {
  const v = visiblePageId(s);
  return { ...s, pages: s.pages.map((p) => (p.id === v ? p : { id: p.id, strokes: [] })) };
}

const newPage = (): BoardPage => ({ id: uid("pg"), strokes: [] });

/** Older saved boards stored each page as a plain list of strokes. */
const asPages = (pages: unknown): BoardPage[] => {
  const list = Array.isArray(pages) ? pages : [];
  const out = list.map((p, i) => (Array.isArray(p) ? { id: `pg_saved_${i}`, strokes: p as Stroke[] } : (p as BoardPage)));
  return out.length ? out : [newPage()];
};

export interface BreakoutRoom {
  id: string;
  name: string;
  /** User ids of the students in the room. */
  members: string[];
}

/** Breakout rooms (spec section 32): small groups, each with its own room and whiteboard. */
export interface Breakout {
  /** "closing": everyone is being brought back, at `closesAt`. */
  status: "open" | "closing";
  startedAt: string;
  rooms: BreakoutRoom[];
  /** Timer end, or null for no time limit. */
  endsAt: string | null;
  closesAt?: string;
  /** Bring everyone back automatically when the timer ends. */
  autoReturn: boolean;
  /** Students may go back to the main room on their own. */
  allowReturn: boolean;
  /** Students pick their own room. */
  choose: boolean;
  /** Each room's whiteboard. */
  boards: Record<string, Stroke[]>;
  /** Rooms asking the teacher for help. */
  help: string[];
  /** The room the teacher is visiting, if any. */
  visiting: string | null;
  /** Last message the teacher broadcast to every room. */
  broadcast?: { text: string; at: string };
  /** Students who went back to the main room early. */
  inMain: string[];
}

export type BreakoutRequest = { act: "help"; room: string } | { act: "pick"; room: string } | { act: "return" } | { act: "rejoin" };

/** The teacher's laser pointer: where on which board page (0–1 board coordinates). Sent live, never stored. */
export interface Laser {
  pageId?: string;
  x: number;
  y: number;
}

type Msg =
  | { k: "hello"; from: string }
  | { k: "state"; state: StageState }
  | { k: "stroke"; pageId?: string; stroke: Stroke; room?: string }
  /** More points for a stroke being drawn, from position `from` in its points. */
  | { k: "ink"; pageId?: string; id: string; from: number; pts: number[]; room?: string }
  | { k: "undo"; pageId?: string; id: string; room?: string }
  | { k: "bo"; from: string; req: BreakoutRequest }
  | { k: "frame"; data: string }
  | { k: "laser"; at: Laser | null }
  | { k: "media"; media: SharedVideo }
  | { k: "handover"; state: StageState }
  | { k: "bye" }
  | { k: "ended" };

const EMPTY: StageState = { mode: "video", pages: [{ id: "pg_first", strokes: [] }], page: 0, pinned: null, drawers: "none" };

export const canDraw = (drawers: Drawers, userId: string) => drawers === "all" || (Array.isArray(drawers) && drawers.includes(userId));

/** The breakout room a user is in, if any. */
export const roomOf = (b: Breakout | null | undefined, userId: string) => b?.rooms.find((r) => r.members.includes(userId));

const strokesOn = (s: StageState, pageId: string | undefined, room?: string): Stroke[] => (room ? s.breakout?.boards[room] : s.pages.find((p) => p.id === pageId)?.strokes) ?? [];

const upsert = (strokes: Stroke[], s: Stroke) => {
  const i = strokes.findIndex((x) => x.id === s.id);
  if (i === -1) return [...strokes, s];
  const next = strokes.slice();
  next[i] = s;
  return next;
};

const isMsg = (v: unknown): v is Msg => typeof v === "object" && v !== null && typeof (v as { k?: unknown }).k === "string";

/**
 * `transport` carries the stage on the platform's video service (cpback Phase
 * 6d); null while it connects. Left out, the prototype's tab relay is used.
 * `hostId` is the teacher in that room now, if they are there.
 */
export function useStageSync({ liveId, selfId, isHost, lesson, transport, hostId }: { liveId: string; selfId: string; isHost: boolean; lesson?: { title: string; body: string } | null; transport?: StageTransport | null; hostId?: string }) {
  const storeKey = `classroom-stage:${liveId}`;
  const [state, setState] = useState<StageState>(() => {
    if (!isHost) return EMPTY;
    // The teacher's board survives a reload of their tab.
    try {
      const saved = sessionStorage.getItem(storeKey);
      if (saved) {
        const restored = JSON.parse(saved) as StageState;
        return { ...EMPTY, ...restored, pages: asPages(restored.pages), mode: "video", media: null };
      }
    } catch {
      /* ignore */
    }
    return { ...EMPTY, pages: [newPage()] };
  });
  const [frame, setFrame] = useState<string | null>(null);
  const [laser, setLaser] = useState<Laser | null>(null);
  const laserTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [simulated, setSimulated] = useState(() => !isHost && transport === undefined && typeof BroadcastChannel === "undefined");
  const [hostConnected, setHostConnected] = useState(isHost);
  /** The teacher's device left the class (e.g. their connection dropped); they come back as host. */
  const [hostLeft, setHostLeft] = useState(false);
  const [ended, setEnded] = useState(false);
  const sendRef = useRef<((m: Msg, to?: string[]) => void) | null>(null);
  const heardHost = useRef(false);
  const stateRef = useRef(state);
  const onRequest = useRef<(from: string, req: BreakoutRequest) => void>(() => {});
  useEffect(() => {
    stateRef.current = state;
    if (isHost) {
      try {
        sessionStorage.setItem(storeKey, JSON.stringify({ ...state, presentation: undefined }));
      } catch {
        // Quota or blocked storage: what is stored is an older board. Without the name this tab saves
        // under (lib/api/live-board.ts), a reload is given the server's copy instead.
        try {
          sessionStorage.removeItem(writerKey(liveId));
        } catch {
          /* the board just won't survive a reload */
        }
      }
    }
  }, [state, isHost, storeKey, liveId]);

  const post = useCallback((m: Msg) => sendRef.current?.(m), []);

  // ------------------------------------------------------------ channel
  useEffect(() => {
    // On the platform's video service, nothing is sent until the room is connected.
    if (transport === null) return;
    if (!transport && typeof BroadcastChannel === "undefined") return;
    const ch = transport ? null : new BroadcastChannel(`katon360-classroom-live:${liveId}`);
    const send = (m: Msg, to?: string[]) => (transport ? (m.k === "laser" ? transport.sendLossy(m) : transport.send(m, to)) : ch!.postMessage(m));
    sendRef.current = send;
    // `from` is null for the prototype's tabs. In a real room only the teacher sets the stage, and a
    // student's writing counts only where they may draw: on the class board when allowed, or in their group's room.
    const handle = (m: Msg, from: Sender | null) => {
      if (from && from.identity === selfId) return;
      const fromHost = !from || from.role === "host";
      const st = stateRef.current;
      if (m.k === "hello") {
        // A late joiner asks for the current stage; only the teacher answers.
        if (isHost) send({ k: "state", state: forStudents(st) }, from ? [from.identity] : undefined);
      } else if (m.k === "state") {
        if (isHost || !fromHost) return;
        heardHost.current = true;
        setSimulated(false);
        setHostConnected(true);
        setHostLeft(false);
        setState(m.state);
        if (m.state.mode !== "screen") setFrame(null);
      } else if (m.k === "stroke") {
        if (from && !fromHost && (m.stroke.by !== from.identity || !(m.room ? roomOf(st.breakout, from.identity)?.id === m.room : canDraw(st.drawers, from.identity)))) return;
        setState((s) => applyStroke(s, m.pageId, m.stroke, m.room));
      } else if (m.k === "ink") {
        if (from && !fromHost && !(m.room ? roomOf(st.breakout, from.identity)?.id === m.room : canDraw(st.drawers, from.identity))) return;
        setState((s) => {
          const now = strokesOn(s, m.pageId, m.room).find((x) => x.id === m.id && (!from || fromHost || x.by === from.identity));
          const pts = now && addInk(now.pts, m.from, m.pts);
          return pts ? applyStroke(s, m.pageId, { ...now, pts }, m.room) : s;
        });
      } else if (m.k === "undo") {
        if (from && !fromHost) {
          const list = m.room ? (st.breakout?.boards[m.room] ?? []) : (st.pages.find((p) => p.id === m.pageId)?.strokes ?? []);
          if (list.find((x) => x.id === m.id)?.by !== from.identity) return;
        }
        setState((s) => removeStroke(s, m.pageId, m.id, m.room));
      } else if (m.k === "bo") {
        if (isHost && (!from || from.role === "member")) onRequest.current(from ? from.identity : m.from, m.req);
      } else if (!fromHost) {
        return;
      } else if (m.k === "frame") {
        if (!isHost) setFrame(m.data);
      } else if (m.k === "handover") {
        // The teacher joined from another device or browser: the new session takes over the board as it was.
        // (The video service closes the older session itself.)
        if (!isHost || transport) return;
        setState(m.state);
        send({ k: "state", state: forStudents(m.state) });
      } else if (m.k === "laser") {
        if (isHost) return;
        setLaser(m.at);
        // The pointer fades if the teacher stops moving it (or their tab goes away).
        clearTimeout(laserTimer.current);
        if (m.at) laserTimer.current = setTimeout(() => setLaser(null), 2500);
      } else if (m.k === "media") {
        if (!isHost) setState((s) => ({ ...s, media: m.media }));
      } else if (m.k === "ended") {
        if (!isHost) setEnded(true);
      } else if (m.k === "bye") {
        if (isHost) return;
        setHostConnected(false);
        setHostLeft(true);
        setState((s) => ({ ...s, mode: "video" }));
        setFrame(null);
      }
    };
    let stop: () => void;
    if (transport) stop = transport.listen((raw, from) => isMsg(raw) && handle(raw, from));
    else {
      ch!.onmessage = (e: MessageEvent<Msg>) => handle(e.data, null);
      stop = () => ch!.close();
    }
    if (isHost) send({ k: "state", state: forStudents(stateRef.current) });
    else send({ k: "hello", from: selfId });
    // No teacher tab answered: a simulated teacher runs the stage for this student (prototype only).
    const fallback = isHost || transport ? undefined : setTimeout(() => !heardHost.current && setSimulated(true), 1500);
    const bye = () => isHost && !transport && send({ k: "bye" });
    window.addEventListener("pagehide", bye);
    return () => {
      clearTimeout(fallback);
      bye();
      window.removeEventListener("pagehide", bye);
      stop();
      sendRef.current = null;
    };
  }, [liveId, isHost, selfId, transport]);

  // The teacher sends the stage when they join. A student it didn't reach asks for it, with the
  // whole class spread over a second so a class that all missed it doesn't ask at once.
  useEffect(() => {
    if (isHost || !transport || !hostId) return;
    const timers = [1500, 4000, 10_000].map((ms) => setTimeout(() => !heardHost.current && sendRef.current?.({ k: "hello", from: selfId }, [hostId]), ms + Math.random() * 1000));
    return () => {
      timers.forEach(clearTimeout);
      heardHost.current = false;
    };
  }, [isHost, transport, hostId, selfId]);

  // ------------------------------------------------------------ teacher actions (broadcast the whole stage)
  const commit = useCallback(
    (fn: (s: StageState) => StageState) => {
      setState((s) => {
        const next = fn(s);
        post({ k: "state", state: forStudents(next) });
        return next;
      });
    },
    [post],
  );

  // Opening the whiteboard remembers what was showing (a presentation or screen share) so closing it
  // returns there; the presentation itself is kept until another one replaces it.
  const setMode = useCallback(
    (mode: StageMode, presentation?: { title: string; body: string }) =>
      commit((s) => ({ ...s, mode, prevMode: mode === "whiteboard" && s.mode !== "whiteboard" ? s.mode : s.prevMode, presentation: presentation ?? s.presentation })),
    [commit],
  );
  // Flip chart (teacher): move between pages, add, duplicate, reorder, delete, pin.
  const setPage = useCallback((page: number) => commit((s) => ({ ...s, page: Math.max(0, Math.min(page, s.pages.length - 1)) })), [commit]);
  /** A new blank page straight after the current one. */
  const addPage = useCallback(() => commit((s) => ({ ...s, pages: [...s.pages.slice(0, s.page + 1), newPage(), ...s.pages.slice(s.page + 1)], page: s.page + 1 })), [commit]);
  const duplicatePage = useCallback(
    (id: string) =>
      commit((s) => {
        const i = s.pages.findIndex((p) => p.id === id);
        if (i === -1) return s;
        const copy = { ...s.pages[i]!, id: uid("pg"), strokes: s.pages[i]!.strokes.map((x) => ({ ...x, id: uid("stk") })) };
        return { ...s, pages: [...s.pages.slice(0, i + 1), copy, ...s.pages.slice(i + 1)], page: i + 1 };
      }),
    [commit],
  );
  const movePage = useCallback(
    (id: string, by: -1 | 1) =>
      commit((s) => {
        const i = s.pages.findIndex((p) => p.id === id);
        const j = i + by;
        if (i === -1 || j < 0 || j >= s.pages.length) return s;
        const pages = s.pages.slice();
        [pages[i], pages[j]] = [pages[j]!, pages[i]!];
        const current = s.pages[s.page]!.id;
        return { ...s, pages, page: pages.findIndex((p) => p.id === current) };
      }),
    [commit],
  );
  /** Deletes a page; the last page left is emptied instead. A deleted pinned page unpins. */
  const deletePage = useCallback(
    (id: string) =>
      commit((s) => {
        if (s.pages.length === 1) return { ...s, pages: [newPage()], page: 0, pinned: null };
        const i = s.pages.findIndex((p) => p.id === id);
        if (i === -1) return s;
        const current = s.pages[s.page]!.id;
        const pages = s.pages.filter((p) => p.id !== id);
        const page = current === id ? Math.min(i, pages.length - 1) : pages.findIndex((p) => p.id === current);
        return { ...s, pages, page, pinned: s.pinned === id ? null : s.pinned };
      }),
    [commit],
  );
  /** Pin a page for students (null: students follow the teacher's page again). */
  const pinPage = useCallback((id: string | null) => commit((s) => ({ ...s, pinned: id })), [commit]);
  /**
   * Opens a saved flip chart: its pages are added after the current page (or
   * replace the board). With `keepPrivate`, students stay on the page they see
   * now (it's pinned), so the new pages are private until shown.
   */
  const loadPages = useCallback(
    // `chart` is set when opening a saved flip chart; imported documents leave it as it is.
    (pages: BoardPage[], opts: { replace: boolean; keepPrivate: boolean; chart?: { id: string; title: string } }) =>
      commit((s) => {
        const fresh = (pages.length ? pages : [{ id: "", strokes: [] }]).map((p) => ({ id: uid("pg"), strokes: p.strokes.map((x) => ({ ...x })), ...(p.background ? { background: p.background } : {}) }));
        const chart = opts.chart ?? s.chart;
        if (opts.replace) return { ...s, pages: fresh, page: 0, pinned: null, chart };
        const pinned = opts.keepPrivate ? (s.pinned ?? visiblePageId(s) ?? null) : s.pinned;
        return { ...s, pages: [...s.pages.slice(0, s.page + 1), ...fresh, ...s.pages.slice(s.page + 1)], page: s.page + 1, pinned, chart };
      }),
    [commit],
  );
  /** The board the server kept of this class, on the teacher's return; pages only this screen has follow it. */
  const restorePages = useCallback(
    (kept: BoardPage[]) =>
      commit((s) => {
        const pages = mergedBoard(kept, s.pages);
        const here = s.pages[s.page];
        return { ...s, pages, page: Math.max(0, here && here.strokes.length ? pages.findIndex((p) => p.id === here.id) : 0) };
      }),
    [commit],
  );
  const setChart = useCallback((chart: { id: string; title: string } | null) => commit((s) => ({ ...s, chart })), [commit]);
  const clearPage = useCallback(() => commit((s) => ({ ...s, pages: s.pages.map((p, i) => (i === s.page ? { ...p, strokes: [] } : p)) })), [commit]);
  const setDrawers = useCallback((drawers: Drawers) => commit((s) => ({ ...s, drawers })), [commit]);

  // ------------------------------------------------------------ a video played for everyone (teacher, spec section 32.3)
  /** Puts a video on the stage; every screen plays it itself. */
  const playMedia = useCallback((media: SharedVideo) => commit((s) => ({ ...s, mode: "media", media })), [commit]);
  /** Play, pause and seek: only the video's timing is sent, not the whole stage. */
  const updateMedia = useCallback(
    (media: SharedVideo) => {
      setState((s) => (s.media ? { ...s, media } : s));
      post({ k: "media", media });
    },
    [post],
  );
  const stopMedia = useCallback(() => commit((s) => ({ ...s, mode: s.mode === "media" ? "video" : s.mode, prevMode: s.prevMode === "media" ? "video" : s.prevMode, media: null })), [commit]);

  // ------------------------------------------------------------ pause (teacher)
  const pause = useCallback((minutes: number) => commit((s) => ({ ...s, pause: { since: new Date().toISOString(), until: new Date(Date.now() + minutes * 60_000).toISOString() } })), [commit]);
  const extendPause = useCallback((minutes: number) => commit((s) => (s.pause ? { ...s, pause: { ...s.pause, until: new Date(Math.max(Date.now(), Date.parse(s.pause.until)) + minutes * 60_000).toISOString() } } : s)), [commit]);
  const resume = useCallback(() => commit((s) => ({ ...s, pause: null })), [commit]);

  // ------------------------------------------------------------ breakout rooms (teacher)
  const setBreakout = useCallback((fn: (b: Breakout | null) => Breakout | null) => commit((s) => ({ ...s, breakout: fn(s.breakout ?? null) })), [commit]);
  // Students' requests reach the teacher, who updates the rooms for everyone.
  useEffect(() => {
    onRequest.current = (from, req) =>
      setBreakout((b) => {
        if (!b) return b;
        if (req.act === "help") return b.help.includes(req.room) ? b : { ...b, help: [...b.help, req.room] };
        if (req.act === "pick") return { ...b, rooms: b.rooms.map((r) => ({ ...r, members: r.id === req.room ? [...r.members.filter((x) => x !== from), from] : r.members.filter((x) => x !== from) })) };
        if (req.act === "return") return b.inMain.includes(from) ? b : { ...b, inMain: [...b.inMain, from] };
        return { ...b, inMain: b.inMain.filter((x) => x !== from) };
      });
  }, [setBreakout]);
  /** A student asks something of the teacher (help, pick a room, go back to the main room or rejoin their room). */
  const request = useCallback((req: BreakoutRequest) => post({ k: "bo", from: selfId, req }), [post, selfId]);

  // ------------------------------------------------------------ anyone allowed to draw (the class board, or a breakout room's board)
  // The teacher draws on their current page; students on the page they can see. Strokes on a page
  // the teacher is preparing privately aren't sent — students get the page when it's shown.
  const myPageId = useCallback(() => (isHost ? stateRef.current.pages[stateRef.current.page]?.id : visiblePageId(stateRef.current)), [isHost]);
  const sendable = useCallback((pageId: string | undefined, room?: string) => !!room || !isHost || pageId === visiblePageId(stateRef.current), [isHost]);
  // The stroke being drawn, and how many of its numbers the class already has.
  const inking = useRef<{ id: string; sent: number } | null>(null);
  /** `growing`: a pen stroke still being drawn, which only gains points. */
  const drawStroke = useCallback(
    (stroke: Stroke, growing = false, room?: string) => {
      const pageId = room ? undefined : myPageId();
      setState((s) => applyStroke(s, pageId, stroke, room));
      if (!sendable(pageId, room)) return;
      const from = growing && inking.current?.id === stroke.id ? inking.current.sent : 0;
      if (from) post({ k: "ink", pageId, id: stroke.id, from, pts: stroke.pts.slice(from), room });
      else post({ k: "stroke", pageId, stroke, room });
      inking.current = growing ? { id: stroke.id, sent: stroke.pts.length } : null;
    },
    [post, myPageId, sendable],
  );
  const undo = useCallback(
    (room?: string) => {
      const pageId = room ? undefined : myPageId();
      const list = room ? (stateRef.current.breakout?.boards[room] ?? []) : (stateRef.current.pages.find((p) => p.id === pageId)?.strokes ?? []);
      const mine = [...list].reverse().find((x) => x.by === selfId);
      if (!mine) return;
      setState((s) => removeStroke(s, pageId, mine.id, room));
      if (sendable(pageId, room)) post({ k: "undo", pageId, id: mine.id, room });
    },
    [post, selfId, myPageId, sendable],
  );

  /** Removes one item from the board (the Select tool's Delete). */
  const removeItem = useCallback(
    (id: string, room?: string) => {
      const pageId = room ? undefined : myPageId();
      setState((s) => removeStroke(s, pageId, id, room));
      if (sendable(pageId, room)) post({ k: "undo", pageId, id, room });
    },
    [post, myPageId, sendable],
  );

  const sendFrame = useCallback((data: string) => post({ k: "frame", data }), [post]);
  /** Teacher: passes the whole board to the teacher's newer session before this one closes. */
  const handOver = useCallback(() => post({ k: "handover", state: stateRef.current }), [post]);
  // Laser pointer moves are sent at most ~30 times a second; "off" is always sent.
  const lastLaser = useRef(0);
  const sendLaser = useCallback(
    (at: Laser | null) => {
      const t = performance.now();
      if (at && t - lastLaser.current < 33) return;
      lastLaser.current = t;
      post({ k: "laser", at });
    },
    [post],
  );
  /** Teacher ended the class: tell every student's screen. */
  // Its own short-lived channel: the teacher's page may already have left the room when this is sent.
  const announceEnded = useCallback(() => {
    if (transport) return transport.send({ k: "ended" } satisfies Msg);
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(`katon360-classroom-live:${liveId}`);
    ch.postMessage({ k: "ended" } satisfies Msg);
    ch.close();
  }, [liveId, transport]);

  // ------------------------------------------------------------ simulated teacher (student demo with no teacher tab)
  useEffect(() => {
    if (!simulated || isHost) return;
    const script = teacherScript(lesson);
    let t = 0;
    const timer = setInterval(() => {
      const step = script(t++);
      if (step) setState((s) => step(s));
    }, 100);
    return () => clearInterval(timer);
  }, [simulated, isHost, lesson]);

  return { state, frame, laser, sendLaser, handOver, simulated, hostConnected, hostLeft, ended, announceEnded, setMode, setPage, addPage, duplicatePage, movePage, deletePage, pinPage, loadPages, restorePages, setChart, clearPage, setDrawers, playMedia, updateMedia, stopMedia, drawStroke, undo, removeItem, sendFrame, pause, extendPause, resume, setBreakout, request };
}

function applyStroke(s: StageState, pageId: string | undefined, stroke: Stroke, room?: string): StageState {
  if (room) return s.breakout ? { ...s, breakout: { ...s.breakout, boards: { ...s.breakout.boards, [room]: upsert(s.breakout.boards[room] ?? [], stroke) } } } : s;
  return { ...s, pages: s.pages.map((p) => (p.id === pageId ? { ...p, strokes: upsert(p.strokes, stroke) } : p)) };
}

function removeStroke(s: StageState, pageId: string | undefined, id: string, room?: string): StageState {
  if (room) return s.breakout ? { ...s, breakout: { ...s.breakout, boards: { ...s.breakout.boards, [room]: (s.breakout.boards[room] ?? []).filter((x) => x.id !== id) } } } : s;
  return { ...s, pages: s.pages.map((p) => (p.id === pageId ? { ...p, strokes: p.strokes.filter((x) => x.id !== id) } : p)) };
}

export type StageSync = ReturnType<typeof useStageSync>;

// ------------------------------------------------------------------ simulated teacher

/** Shapes the simulated teacher draws: a router connected to three computers, then a tick. */
function diagram(): { color: string; size: number; pts: number[] }[] {
  const rect = (x: number, y: number, w: number, h: number) => [x, y, x + w, y, x + w, y + h, x, y + h, x, y];
  const densify = (pts: number[], n = 12) => {
    const out: number[] = [];
    for (let i = 0; i < pts.length - 2; i += 2) for (let k = 0; k < n; k++) out.push(pts[i]! + ((pts[i + 2]! - pts[i]!) * k) / n, pts[i + 1]! + ((pts[i + 3]! - pts[i + 1]!) * k) / n);
    out.push(pts[pts.length - 2]!, pts[pts.length - 1]!);
    return out;
  };
  const circle = (cx: number, cy: number, r: number) => {
    const pts: number[] = [];
    for (let a = 0; a <= 36; a++) pts.push(cx + r * Math.cos((a / 36) * Math.PI * 2), cy + r * 1.78 * Math.sin((a / 36) * Math.PI * 2));
    return pts;
  };
  return [
    { color: "#2563eb", size: 5, pts: circle(0.5, 0.25, 0.07) },
    { color: "#0f172a", size: 4, pts: densify(rect(0.12, 0.66, 0.14, 0.16)) },
    { color: "#0f172a", size: 4, pts: densify(rect(0.43, 0.66, 0.14, 0.16)) },
    { color: "#0f172a", size: 4, pts: densify(rect(0.74, 0.66, 0.14, 0.16)) },
    { color: "#16a34a", size: 3, pts: densify([0.46, 0.37, 0.19, 0.66]) },
    { color: "#16a34a", size: 3, pts: densify([0.5, 0.375, 0.5, 0.66]) },
    { color: "#16a34a", size: 3, pts: densify([0.54, 0.37, 0.81, 0.66]) },
    { color: "#dc2626", size: 6, pts: densify([0.84, 0.12, 0.87, 0.18, 0.94, 0.06], 8) },
  ];
}

/**
 * Timeline, in 100 ms ticks: presents the lesson, switches to the whiteboard
 * and draws the diagram stroke by stroke, lets students draw for a while,
 * then goes back to presenting. Repeats every two and a half minutes.
 */
function teacherScript(lesson?: { title: string; body: string } | null) {
  const shapes = diagram();
  const TEACHER = "simulated-teacher";
  const ids = shapes.map(() => uid("stk"));
  const board = 150; // whiteboard from 15 s
  const drawEnd = board + 20 + shapes.length * 25;
  const cycle = 1500;
  return (tick: number): ((s: StageState) => StageState) | null => {
    const t = tick % cycle;
    if (t === 0) return (s) => (lesson ? { ...s, mode: "presentation", presentation: lesson } : { ...s, mode: "video" });
    if (t === board) return (s) => ({ ...s, mode: "whiteboard", presentation: undefined, pages: [{ id: "pg_sim", strokes: [] }], page: 0, pinned: null, drawers: "none" });
    if (t > board + 20 && t <= drawEnd) {
      const i = Math.floor((t - board - 21) / 25);
      const shape = shapes[i];
      if (!shape) return null;
      const progress = Math.min(1, ((t - board - 21) % 25) / 18 + 0.06);
      const n = Math.max(2, Math.round((shape.pts.length / 2) * progress));
      const stroke: Stroke = { id: ids[i]!, by: TEACHER, color: shape.color, size: shape.size, pts: shape.pts.slice(0, n * 2) };
      return (s) => ({ ...s, pages: [{ id: "pg_sim", strokes: upsert(s.pages[0]?.strokes ?? [], stroke) }] });
    }
    if (t === drawEnd + 30) return (s) => ({ ...s, drawers: "all" });
    if (t === drawEnd + 330) return (s) => ({ ...s, drawers: "none" });
    if (t === drawEnd + 380) return (s) => (lesson ? { ...s, mode: "presentation", presentation: lesson } : { ...s, mode: "video" });
    return null;
  };
}
