"use client";

import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Whiteboard } from "@/components/classroom/whiteboard";
import { SharedVideoStage } from "@/components/classroom/shared-video";
import { PlayVideoDialog } from "@/components/classroom/play-video-dialog";
import { DocImportDialog, type CourseFile } from "@/components/classroom/doc-import-dialog";
import { PollPanel } from "@/components/classroom/poll-panel";
import { flipChartImages, useFlipChartPdf } from "@/components/classroom/flip-chart-files";
import type { FlipChartActions } from "@/components/classroom/flip-chart-menu";
import { refused } from "@/components/live/api-live";
import { BreakoutChooser, BreakoutOverview, BreakoutRoomBar, BreakoutSetup, type Member } from "@/components/classroom/breakout";
import { canDraw, roomOf, useStageSync, visiblePageId, type Breakout } from "@/components/classroom/stage-sync";
import type { Poll } from "@/components/classroom/use-classroom";
import { api, unwrap } from "@/lib/api/client";
import { useApiCourse } from "@/lib/api/courses";
import { thumbPage, titledPages, useFlipChartActions, useFlipCharts } from "@/lib/api/flip-charts";
import { pageHasContent } from "@/lib/board";
import { useLiveActions, type LiveRow } from "@/lib/api/live";
import { useLiveBoard } from "@/lib/api/live-board";
import { scope } from "@/lib/api/workspace";
import { liveKitStageTransport } from "@/lib/live/stage-transport";
import type { LiveKitRoom, Sender } from "@/lib/live/use-livekit-room";
import { lessonPages } from "@/lib/lesson-pages";
import { expectedPosition, videoAt, type SharedVideo } from "@/lib/shared-video";
import { useScope } from "@/lib/session";
import { useNow } from "@/lib/use-now";
import { uid } from "@/lib/helpers";
import type { BoardPage, PageBackground } from "@/lib/types";

/**
 * The class's main stage on the platform's video service (cp spec section 32,
 * cpback Phase 6d): the whiteboard with its flip-chart pages, presenting a
 * lesson or document on it, a video played for everyone, polls and breakout
 * rooms. It reuses the prototype's stage (components/classroom) and carries
 * it on the LiveKit room's data channel. Only the teacher sets the stage;
 * students write only where they're allowed to.
 */

const COLORS = ["#2563eb", "#16a34a", "#dc2626", "#9333ea", "#ea580c", "#0891b2", "#ca8a04", "#db2777"];
const colorOf = (id: string) => COLORS[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length]!;

// ------------------------------------------------------------------ polls

type PollMsg = { k: "hello" } | { k: "polls"; polls: Poll[] } | { k: "vote"; poll: string; option: number };

/** Live polls (spec section 32): the teacher's screen keeps them; votes come to it and it tells the class. */
export function useLivePolls(room: LiveKitRoom, host: boolean) {
  const [polls, setPolls] = useState<Poll[]>([]);
  const connected = room.state === "connected";
  const { listen, publish } = room;
  const me = room.identity;
  const pollsRef = useRef(polls);
  useEffect(() => {
    pollsRef.current = polls;
  }, [polls]);
  const send = useCallback((m: PollMsg, to?: string[]) => void publish("poll", JSON.stringify(m), { to }), [publish]);
  const share = useCallback(
    (next: Poll[]) => {
      setPolls(next);
      send({ k: "polls", polls: next });
    },
    [send],
  );

  useEffect(() => {
    if (!connected) return;
    const off = listen("poll", (text: string, from: Sender) => {
      let m: PollMsg;
      try {
        m = JSON.parse(text) as PollMsg;
      } catch {
        return;
      }
      if (host && m.k === "hello") send({ k: "polls", polls: pollsRef.current }, [from.identity]);
      else if (host && m.k === "vote" && from.role === "member") {
        const next = pollsRef.current.map((p) => (p.id === m.poll && p.open && Number.isInteger(m.option) && m.option >= 0 && m.option < p.options.length ? { ...p, votes: { ...p.votes, [from.identity]: m.option } } : p));
        share(next);
      } else if (!host && m.k === "polls" && from.role === "host" && Array.isArray(m.polls)) setPolls(m.polls.slice(-50));
    });
    if (!host) send({ k: "hello" });
    return off;
  }, [connected, host, listen, send, share]);

  return {
    polls,
    createPoll: (question: string, options: string[]) => share([...pollsRef.current.map((p) => ({ ...p, open: false })), { id: uid("poll"), question, options, votes: {}, open: true }]),
    closePoll: (id: string) => share(pollsRef.current.map((p) => (p.id === id ? { ...p, open: false } : p))),
    vote: (poll: string, option: number) => {
      if (!me) return;
      setPolls((list) => list.map((p) => (p.id === poll ? { ...p, votes: { ...p.votes, [me]: option } } : p)));
      send({ k: "vote", poll, option });
    },
  };
}

// ------------------------------------------------------------------ the stage

export function useApiStage(live: LiveRow, room: LiveKitRoom) {
  const host = live.my_role === "host";
  const me = room.identity ?? "";
  const connected = room.state === "connected";
  const { listen, publish, limitTo } = room;
  const transport = useMemo(() => (connected ? liveKitStageTransport({ listen, publish }) : null), [connected, listen, publish]);
  useEffect(() => () => transport?.close(), [transport]);
  const hostId = room.people.find((p) => p.role === "host")?.identity;
  const stage = useStageSync({ liveId: live.id, selfId: me, isHost: host, transport, hostId });
  const polls = useLivePolls(room, host);
  const boardDone = useLiveBoard({ liveId: live.id, on: host && connected, pages: stage.state.pages, current: stage.state.pages[stage.state.page]?.id, restore: stage.restorePages });
  const actions = useLiveActions();
  const savedCharts = useFlipCharts(host);
  const downloadPdf = useFlipChartPdf();
  const chartActions = useFlipChartActions();
  const now = useNow(1000);

  const whiteboard = stage.state.mode === "whiteboard";
  const media = stage.state.mode === "media" ? (stage.state.media ?? null) : null;
  const shownPageId = visiblePageId(stage.state);
  const boardPage = host ? stage.state.pages[stage.state.page] : stage.state.pages.find((p) => p.id === shownPageId);
  const iCanDraw = host || canDraw(stage.state.drawers, me);
  const students = room.people.filter((p) => p.role === "member");

  // Students hear what the teacher opens, and whether they may draw.
  const mode = stage.state.mode;
  const seenMode = useRef(mode);
  useEffect(() => {
    if (host || seenMode.current === mode) return;
    seenMode.current = mode;
    if (mode === "whiteboard") toast.message("The teacher opened the whiteboard");
    else if (mode === "media") toast.message("The teacher is playing a video");
  }, [mode, host]);
  const drawers = stage.state.drawers;
  const answering = Array.isArray(drawers) && drawers.length === 1 ? drawers[0] : undefined;
  const answeringName = answering ? room.people.find((p) => p.identity === answering)?.name : undefined;
  const boardLabel = host ? undefined : answering === me ? "Your turn — answer on the board" : answeringName ? `${answeringName} is answering · view only` : undefined;
  const allowed = !host && canDraw(drawers, me);
  const seenAllowed = useRef(allowed);
  useEffect(() => {
    if (seenAllowed.current === allowed) return;
    seenAllowed.current = allowed;
    toast.message(allowed ? (answering === me ? "Your turn — the teacher asked you to answer on the whiteboard" : "The teacher has let you draw on the whiteboard") : "Drawing on the whiteboard is off");
  }, [allowed, answering, me]);

  // ------------------------------------------------------------ breakout rooms (spec section 32)
  const bo = stage.state.breakout ?? null;
  const members = useMemo(() => new Map<string, Member>(students.map((p) => [p.identity, { id: p.identity, name: p.name, color: colorOf(p.identity), speaking: p.speaking }])), [students]);
  const myRoom = host ? undefined : roomOf(bo, me);
  const inMain = !host && !!bo && !!myRoom && bo.inMain.includes(me);
  const choosing = !host && !!bo && bo.status === "open" && bo.choose && !myRoom;
  const visiting = host && bo?.visiting ? bo.rooms.find((r) => r.id === bo.visiting) : undefined;
  const activeRoom = visiting ?? (myRoom && !inMain ? myRoom : undefined);
  const overview = host && !!bo && !visiting;
  const setBreakout = stage.setBreakout;
  const updateBo = (fn: (b: Breakout) => Breakout) => setBreakout((b) => (b ? fn(b) : b));
  const closeRooms = () => updateBo((b) => ({ ...b, status: "closing", closesAt: new Date(Date.now() + 30_000).toISOString(), visiting: null }));
  const finishBreakout = async () => {
    if (!bo) return;
    setBreakout(() => null);
    try {
      await actions.breakout(live.id, bo.startedAt, bo.rooms.length);
    } catch {
      /* the round still ended; it just won't show on the class report */
    }
    // Each group's whiteboard goes to the course, as in the demo (spec section 32).
    const withBoards = bo.rooms.filter((r) => (bo.boards[r.id]?.length ?? 0) > 0);
    let saved = 0;
    if (withBoards.length) {
      try {
        const images = await flipChartImages(withBoards.map((r) => ({ id: r.id, strokes: bo.boards[r.id]! })));
        saved = await chartActions.addToCourse(live.course.id, withBoards.map((r, i) => ({ title: `${r.name} whiteboard — ${live.title}`, image: images[i]! })), `From the live class on ${today()}.`);
      } catch {
        toast.error("The group whiteboards couldn't be saved to the course.");
      }
    }
    toast.success("Everyone is back in the main room", { description: saved ? `${saved} group whiteboard${saved === 1 ? "" : "s"} saved to the course.` : undefined });
  };
  const boStatus = bo?.status;
  const boEnds = bo?.endsAt ? Date.parse(bo.endsAt) : null;
  const boCloses = bo?.closesAt ? Date.parse(bo.closesAt) : null;
  const boAuto = !!bo?.autoReturn;
  // The teacher's screen runs the timers: time up → 30-second countdown → everyone back.
  const finishing = useRef(false);
  useEffect(() => {
    if (!host || !boStatus) {
      finishing.current = false;
      return;
    }
    if (boStatus === "open" && boAuto && boEnds && now >= boEnds) closeRooms();
    if (boStatus === "closing" && boCloses && now >= boCloses && !finishing.current) {
      finishing.current = true;
      void finishBreakout();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the clock drives this
  }, [now, host, boStatus, boEnds, boCloses, boAuto]);
  // Students who arrive while rooms are open go to the smallest room (unless students choose their own).
  const lateJoiners = host && bo && boStatus === "open" && !bo.choose ? students.filter((p) => !bo.rooms.some((r) => r.members.includes(p.identity))).map((p) => p.identity).join(",") : "";
  useEffect(() => {
    if (!lateJoiners) return;
    setBreakout((b) => {
      if (!b) return b;
      let rooms = b.rooms;
      for (const id of lateJoiners.split(",")) {
        if (rooms.some((r) => r.members.includes(id))) continue;
        const smallest = [...rooms].sort((x, y) => x.members.length - y.members.length)[0]!;
        rooms = rooms.map((r) => (r.id === smallest.id ? { ...r, members: [...r.members, id] } : r));
      }
      return { ...b, rooms };
    });
  }, [lateJoiners, setBreakout]);
  const boStarted = bo?.startedAt;
  const seenBo = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (host || seenBo.current === boStarted) return;
    const was = seenBo.current;
    seenBo.current = boStarted;
    if (boStarted) toast.message("Breakout rooms are open", { description: "You're working in a small group now." });
    else if (was) toast.message("You're back in the main room");
  }, [boStarted, host]);
  const bcast = bo?.broadcast;
  const seenBcast = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!bcast || seenBcast.current === bcast.at) return;
    seenBcast.current = bcast.at;
    if (!host) toast.message("Message from the teacher", { description: bcast.text, duration: 10000 });
  }, [bcast, host]);
  const warned = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (host || !boEnds || boStatus !== "open" || warned.current === boStarted) return;
    if (boEnds - now <= 60_000 && boEnds > now) {
      warned.current = boStarted;
      toast.warning("One minute left in breakout rooms");
    }
  }, [now, boEnds, boStatus, boStarted, host]);

  // Who this screen sees and hears: in a group, only the group (and the teacher); the teacher
  // hears the group they visit, and nobody while looking over all the rooms.
  const together = bo ? (host ? (visiting ? visiting.members : []) : activeRoom ? [...activeRoom.members, ...(hostId ? [hostId] : [])] : null) : null;
  const togetherKey = together === null ? null : [...together].sort().join(",");
  const people = room.people.length;
  useEffect(() => {
    if (!connected) return;
    void limitTo(togetherKey === null ? null : togetherKey ? togetherKey.split(",") : []);
  }, [connected, limitTo, togetherKey, people]);
  const only = useMemo(() => (togetherKey === null ? null : new Set([...(togetherKey ? togetherKey.split(",") : []), me])), [togetherKey, me]);

  // ------------------------------------------------------------ a video for everyone (spec section 32.3)
  const pauseVideo = () => {
    const m = stage.state.media;
    if (m?.playing) stage.updateMedia(videoAt(m, expectedPosition(m), false));
  };
  const playVideo = (v: SharedVideo) => {
    stage.playMedia(v);
    toast.success("Playing for everyone", { description: "Students see and hear it in their own player, in step with yours." });
  };
  const stopVideo = () => {
    stage.stopMedia();
    toast.message("Video stopped for everyone");
  };

  /** Puts pages on the board for the class and shows the board (spec section 32.2). */
  const present = (backgrounds: PageBackground[], what: string) => {
    if (!backgrounds.length) return;
    if (stage.state.media) stage.stopMedia();
    stage.loadPages(
      backgrounds.map((background) => ({ id: "", strokes: [], background })),
      { replace: false, keepPrivate: false },
    );
    stage.setMode("whiteboard");
    toast.success(`Presenting ${what}`, { description: "Turn pages below the board, write on it, and use the laser to point. Everyone can zoom." });
  };

  const toggleBoard = () => {
    if (!whiteboard) {
      pauseVideo();
      return stage.setMode("whiteboard");
    }
    const back = stage.state.prevMode === "media" && stage.state.media ? "media" : "video";
    stage.setMode(back);
    if (stage.state.pages.some((p) => p.strokes.length || p.background)) toast.message("Board hidden — your pages are kept", { description: "Tap Whiteboard to show them again." });
  };

  // ---------------------------------------------------------------- flip charts (spec section 32)
  const chartTitle = stage.state.chart?.title ?? live.title.replace(/\s*\(Part \d+\)$/, "");
  const saveChart = async (title: string, asNew = false) => {
    const saved = await chartActions.save({ id: asNew ? undefined : stage.state.chart?.id, title, liveId: live.id, pages: stage.state.pages });
    stage.setChart({ id: saved.id, title: saved.title });
    return saved;
  };
  const addPagesToCourse = async (pages: BoardPage[]) => {
    const images = await flipChartImages(pages);
    return chartActions.addToCourse(live.course.id, titledPages(`Whiteboard — ${chartTitle}`, images), `From the live class on ${today()}.`);
  };
  /** In a few steps with a toast that shows how far it got. */
  const busy = async (loading: string, fallback: string, work: (id: string | number) => Promise<void>) => {
    const id = toast.loading(loading);
    try {
      await work(id);
    } catch (e) {
      toast.dismiss(id);
      refused(e, fallback);
    }
  };
  const flipChart: FlipChartActions = {
    chart: stage.state.chart ?? null,
    pages: stage.state.pages,
    defaultTitle: chartTitle,
    charts: savedCharts.charts.map((c) => ({ id: c.id, title: c.title, pageCount: c.page_count, subject: c.subject?.name ?? null, updatedAt: c.updated_at ?? "", thumb: thumbPage(c.first_page) })),
    onSave: (title, asNew) =>
      void busy("Saving the flip chart…", "The flip chart couldn't be saved. Try again.", async (id) => {
        const saved = await saveChart(title, asNew);
        toast.success(`Saved “${saved.title}”`, { id, description: `${saved.page_count} page${saved.page_count === 1 ? "" : "s"} in Live Classes → Flip charts, ready to open in any class.` });
      }),
    onOpen: (choice, opts) =>
      void busy(`Opening “${choice.title}”…`, "The flip chart couldn't be opened. Try again.", async (id) => {
        const { chart, pages } = await chartActions.open(choice.id);
        stage.loadPages(pages, { ...opts, chart: { id: chart.id, title: chart.title } });
        toast.success(`Opened “${chart.title}”`, { id, description: opts.replace ? "Students see its first page." : opts.keepPrivate ? "Its pages are private — show a page when you're ready." : "Its pages follow the page you're on." });
      }),
    onAddToCourse: () =>
      void busy("Adding the pages to the course…", "The pages couldn't be added to the course. Try again.", async (id) => {
        const n = await addPagesToCourse(stage.state.pages);
        if (n) toast.success(`${n} page${n === 1 ? "" : "s"} added to the course`, { id });
        else toast.message("No pages were added", { id, description: "The course needs a section first." });
      }),
    onDownloadPdf: () =>
      void busy("Making the PDF…", "The PDF couldn't be made. Try again.", async (id) => {
        const n = await downloadPdf(stage.state.pages, chartTitle, live.subject);
        toast.success(`Downloaded ${n} page${n === 1 ? "" : "s"} as PDF`, { id });
      }),
  };
  /**
   * At the end of class: the board's pages go to the course, and to its flip chart when the teacher keeps it.
   * Answers whether it was saved; if not, the server saves what it kept of the board, to both.
   */
  const saveBoard = async (keepChart: boolean) => {
    if (!stage.state.pages.some(pageHasContent)) return true;
    if (keepChart) {
      try {
        const saved = await saveChart(chartTitle);
        toast.success(`Flip chart “${saved.title}” saved`, { description: "Open it from the whiteboard in any class." });
      } catch (e) {
        refused(e, "The flip chart couldn't be saved.");
        return false;
      }
    }
    try {
      const n = await addPagesToCourse(stage.state.pages);
      if (n) toast.success("Whiteboard saved to the course", { description: `${n} page${n === 1 ? "" : "s"} added for students to look back at.` });
    } catch (e) {
      refused(e, "The whiteboard couldn't be saved to the course.");
      return false;
    }
    return true;
  };

  const board = activeRoom && bo ? (
    <Whiteboard label={`${activeRoom.name}'s whiteboard — everyone in the room can draw`} strokes={bo.boards[activeRoom.id] ?? []} selfId={me} canDraw onStroke={(st, growing) => stage.drawStroke(st, growing, activeRoom.id)} onUndo={() => stage.undo(activeRoom.id)} onRemove={(id) => stage.removeItem(id, activeRoom.id)} />
  ) : whiteboard ? (
    <Whiteboard
      label={boardLabel}
      strokes={boardPage?.strokes ?? []}
      background={boardPage?.background}
      laser={!host && stage.laser && (!stage.laser.pageId || stage.laser.pageId === boardPage?.id) ? stage.laser : null}
      onLaser={host ? (at) => stage.sendLaser(at ? { ...at, pageId: boardPage?.id } : null) : undefined}
      selfId={me}
      canDraw={iCanDraw}
      onStroke={stage.drawStroke}
      onUndo={stage.undo}
      onRemove={stage.removeItem}
      host={
        host
          ? {
              page: stage.state.page,
              pages: stage.state.pages,
              shownId: shownPageId,
              pinned: stage.state.pinned ?? null,
              onPage: stage.setPage,
              onAddPage: stage.addPage,
              onDuplicate: stage.duplicatePage,
              onMove: stage.movePage,
              onDelete: (id) => {
                const n = stage.state.pages.findIndex((p) => p.id === id) + 1;
                stage.deletePage(id);
                toast.message(`Page ${n} deleted`);
              },
              onPin: (id) => {
                stage.pinPage(id);
                const n = stage.state.pages.findIndex((p) => p.id === id) + 1;
                toast.message(id ? `Students now see page ${n}` : "Students follow your page again");
              },
              onClear: stage.clearPage,
              flipChart,
              courseFiles: [],
              onImport: (backgrounds, keepPrivate) => {
                stage.loadPages(
                  backgrounds.map((background) => ({ id: "", strokes: [], background })),
                  { replace: false, keepPrivate },
                );
                toast.success(`${backgrounds.length} page${backgrounds.length === 1 ? "" : "s"} added to the board`, { description: keepPrivate ? "They're private — show a page when you're ready." : "Students see the page you're on." });
              },
              drawers: stage.state.drawers,
              students: students.map((p) => ({ id: p.identity, name: p.name })),
              onDrawers: (d) => {
                stage.setDrawers(d);
                const one = Array.isArray(d) && d.length === 1 ? students.find((p) => p.identity === d[0]) : undefined;
                toast.message(d === "none" ? "Only you can draw now" : d === "all" ? "Everyone can draw on the whiteboard" : one ? `${one.name} can answer on the board` : "Drawing updated");
              },
            }
          : undefined
      }
    />
  ) : null;

  const shared = !activeRoom && media ? <SharedVideoStage key={media.url} video={media} isHost={host} silent={room.nearby} onChange={host ? stage.updateMedia : undefined} onStop={host ? stopVideo : undefined} /> : null;

  /** What takes the whole stage instead of the video: the rooms overview, choosing a room. */
  const takeover =
    overview && bo ? (
      <BreakoutOverview
        b={bo}
        now={now}
        members={members}
        onVisit={(id) => updateBo((b) => ({ ...b, visiting: id, help: b.help.filter((x) => x !== id) }))}
        onBroadcast={(text) => (updateBo((b) => ({ ...b, broadcast: { text, at: new Date().toISOString() } })), toast.success("Message sent to every room"))}
        onClose={closeRooms}
        onMove={(userId, roomId) => updateBo((b) => ({ ...b, inMain: b.inMain.filter((x) => x !== userId), rooms: b.rooms.map((r) => ({ ...r, members: r.id === roomId ? [...r.members.filter((x) => x !== userId), userId] : r.members.filter((x) => x !== userId) })) }))}
        onExtend={(m) => updateBo((b) => ({ ...b, endsAt: b.endsAt ? new Date(Math.max(Date.now(), Date.parse(b.endsAt)) + m * 60_000).toISOString() : null }))}
      />
    ) : choosing && bo ? (
      <BreakoutChooser b={bo} members={members} onPick={(id) => (stage.request({ act: "pick", room: id }), toast.message("Joining room…"))} />
    ) : null;

  const banner =
    activeRoom && bo ? (
      <BreakoutRoomBar
        b={bo}
        room={activeRoom}
        now={now}
        members={members}
        isHost={host}
        onHelp={() => (stage.request({ act: "help", room: activeRoom.id }), toast.success("Help requested", { description: "Your teacher will join your room." }))}
        onReturn={() => stage.request({ act: "return" })}
        onLeaveVisit={() => updateBo((b) => ({ ...b, visiting: null }))}
      />
    ) : !host && bo && !choosing ? (
      <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg bg-indigo-950/60 px-3 py-2 text-sm text-slate-100">
        <Users className="size-4" /> Breakout rooms are open.
        {myRoom && bo.status === "open" && (
          <Button size="xs" onClick={() => stage.request({ act: "rejoin" })}>
            Rejoin {myRoom.name}
          </Button>
        )}
      </div>
    ) : null;

  const breakoutSetup = (onDone: () => void) => (
    <BreakoutSetup
      students={students.map((p) => ({ id: p.identity, name: p.name, color: colorOf(p.identity) }))}
      onOpen={(b) => {
        setBreakout(() => b);
        onDone();
        toast.success(`${b.rooms.length} breakout rooms are open`, { description: b.choose ? "Students are choosing their rooms." : "Students have been moved to their rooms." });
      }}
    />
  );

  const pollPanel = <PollPanel room={polls} isHost={host} selfId={me} />;
  const openPoll = polls.polls.find((p) => p.open && p.votes[me] === undefined);

  return {
    stage,
    host,
    whiteboard,
    media,
    board,
    shared,
    takeover,
    banner,
    breakoutOpen: !!bo,
    leaveRoomView: () => updateBo((b) => ({ ...b, visiting: null })),
    breakoutSetup,
    pollPanel,
    openPoll,
    /** In a breakout group: whom this screen shows and plays (null: everyone). */
    only,
    toggleBoard,
    present,
    playVideo,
    stopVideo,
    /** What the end of class saves: whether the board has pages, its flip chart, and the save itself. */
    boardSave: { hasContent: stage.state.pages.some(pageHasContent), chartTitle: stage.state.chart?.title ?? null, save: saveBoard, done: boardDone } satisfies BoardSave,
  };
}

/** What ending the class saves from the board, for the host's End class dialogs beside the room. */
export interface BoardSave {
  hasContent: boolean;
  /** The flip chart the board was opened from, if any. */
  chartTitle: string | null;
  /** Answers whether it was saved. */
  save: (keepChart: boolean) => Promise<boolean>;
  /** The class ended with its board saved: nothing more of it is sent. */
  done: () => void;
}

export const BoardSaveContext = createContext<BoardSave | null>(null);

const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export type ApiStage = ReturnType<typeof useApiStage>;

/** The teacher's Present and Play video pickers, with the course's lessons, documents and videos. */
export function HostStageDialogs({ live, s, presentOpen, setPresentOpen, videoOpen, setVideoOpen, onShareScreen }: { live: LiveRow; s: ApiStage; presentOpen: boolean; setPresentOpen: (o: boolean) => void; videoOpen: boolean; setVideoOpen: (o: boolean) => void; onShareScreen?: () => void }) {
  const { schoolId, sessionId } = useScope();
  const course = useApiCourse(schoolId, sessionId, live.course.id);
  const items = (course.data?.sections ?? []).flatMap((sec) => sec.items ?? []).filter((i) => i.published);
  const lessons = items.filter((i) => i.type === "text").map((i) => ({ id: i.id, title: i.title, body: "" }));
  const videos = items.filter((i) => i.type === "video" && i.url).map((i) => ({ id: i.id, title: i.title, url: i.url! }));
  const files: CourseFile[] = items
    .filter((i) => i.type === "document" && i.file && /\.(pdf|png|jpe?g|gif|webp)$/i.test(i.file.name ?? ""))
    .map((i) => ({
      title: i.title,
      url: `item:${i.id}`,
      fileName: i.file!.name ?? i.title,
      resolve: async () => (await unwrap(api.GET("/v1/content-items/{item}/file", { params: { path: { item: i.id } }, headers: scope(schoolId!, sessionId) }))).data.url,
    }));
  const presentLesson = async (id: string, title: string) => {
    try {
      const item = (await unwrap(api.GET("/v1/content-items/{item}", { params: { path: { item: id } }, headers: scope(schoolId!, sessionId) }))).data;
      s.present(lessonPages(title, item.body ?? ""), title);
    } catch {
      toast.error("The lesson couldn't be opened.");
    }
  };
  return (
    <>
      <DocImportDialog
        mode="present"
        open={presentOpen}
        onOpenChange={setPresentOpen}
        courseFiles={files}
        lessons={lessons}
        onPresentLesson={(l) => void presentLesson(l.id, l.title)}
        onImport={(backgrounds) => s.present(backgrounds, backgrounds[0]?.label?.split(" · ")[0] ?? "the document")}
        onShareScreen={onShareScreen}
        onPlayVideo={() => setVideoOpen(true)}
      />
      <PlayVideoDialog open={videoOpen} onOpenChange={setVideoOpen} courseVideos={videos} onPlay={s.playVideo} />
    </>
  );
}
