"use client";

import { useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CalendarClock, Check, ClipboardList, Coffee, Hourglass, Loader2, LogOut, Mic, MicOff, Play, Radio, ShieldAlert, UserCheck, UserX, Users, Video, VideoOff, Wallpaper, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LinkButton } from "@/components/common/link-button";
import { Field } from "@/components/forms/field";
import { AttendanceDialog, refused } from "@/components/live/api-live";
import { LobbyCheck } from "@/components/live/lobby-check";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { scope } from "@/lib/api/workspace";
import { livePageFor, useLiveActions, useLiveClass, useLobby, type JoinAnswer, type LiveRow } from "@/lib/api/live";
import { useCurrentUser, useScope } from "@/lib/session";
import { useLiveKitRoom, type RoomChoice } from "@/lib/live/use-livekit-room";
import { BACKGROUND_FAILED, NO_BACKGROUND, saveBackground, savedBackground, useBackgroundStream, type BackgroundChoice } from "@/lib/virtual-background";
import { BackgroundPicker } from "@/components/classroom/background-picker";
import { AddTime, ClassTimeBar } from "@/components/classroom/class-time";
import { RoomGone, VideoRoom } from "@/components/live/live-room";
import { BoardSaveContext, type BoardSave } from "@/components/live/api-stage";
import { Checkbox } from "@/components/ui/checkbox";
import { useNow } from "@/lib/use-now";
import { fmtClock, fmtDateTime } from "@/lib/helpers";
import { cn } from "@/lib/utils";

/**
 * The live classroom on the server (spec sections 32 and 33, cpback Phase
 * 6a): the lobby people wait in, and the room's controls. The server decides
 * who may come in and hands out the video room's token; the video itself
 * joins this page with the LiveKit client (Phase 6b).
 */

function Screen({ icon, title, children, back }: { icon: React.ReactNode; title: string; children?: React.ReactNode; back: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center p-6 text-center">
      {icon}
      <h1 className="mt-3 text-xl font-semibold">{title}</h1>
      {children && <div className="mt-1 max-w-md text-sm text-slate-400">{children}</div>}
      <LinkButton href={back} className="mt-6">
        Back
      </LinkButton>
    </div>
  );
}

/** Asks to join every few seconds while the class hasn't started or the host hasn't let the reader in. */
function useJoin(id: string, live: LiveRow | undefined) {
  const { schoolId } = useScope();
  const [answer, setAnswer] = useState<JoinAnswer | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const status = live?.status;
  useEffect(() => {
    if (!schoolId || !status || status === "ended" || status === "cancelled") return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      try {
        const a = (await unwrap(api.POST("/v1/live-classes/{live}/join", { headers: scope(schoolId), params: { path: { live: id } } }))).data;
        if (!alive) return;
        setAnswer(a);
        setRefusal(null);
        if (a.state !== "admitted") timer = setTimeout(() => void ask(), a.state === "not_started" ? 15_000 : 5_000);
      } catch (e) {
        if (!alive) return;
        setRefusal(e instanceof ApiError ? e.code : "ERROR");
        // Removed people are let back in by the host; keep asking.
        timer = setTimeout(() => void ask(), 10_000);
      }
    };
    void ask();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [id, status, schoolId]);
  return { answer, refusal };
}

/** The lobby: what the class is, when it starts, and the way in. */
export function ApiLobby({ id }: { id: string }) {
  const me = useCurrentUser();
  const router = useRouter();
  const back = livePageFor(me?.portal);
  const { query, live } = useLiveClass(id, 10_000);
  const { answer, refusal } = useJoin(id, live);
  const actions = useLiveActions();
  const now = useNow(15_000);
  const [starting, setStarting] = useState(false);

  if (query.isPending) return <Screen icon={<Loader2 className="size-10 animate-spin text-slate-400" />} title="Opening the class…" back={back} />;
  if (!live) return <Screen icon={<ShieldAlert className="size-10 text-red-400" />} title="You can't join this class" back={back}>Live classes are open to the subject teacher and the students registered for that class and subject.</Screen>;
  if (live.status === "cancelled") return <Screen icon={<X className="size-10 text-slate-400" />} title="This class was cancelled" back={back} />;
  if (live.status === "ended") return <ApiEnded id={id} />;
  if (refusal === "REMOVED") return <Screen icon={<UserX className="size-10 text-red-400" />} title="You were removed from this class" back={back}>You can join again when the teacher lets you back in — this page updates automatically.</Screen>;

  const host = live.my_role === "host";
  const minutesToStart = Math.round((Date.parse(live.scheduled_at) - now) / 60_000);
  const start = async () => {
    setStarting(true);
    try {
      await actions.start(id);
      toast.success("Class started — students have been notified");
      await query.refetch();
    } catch (e) {
      refused(e, "The class couldn't start.");
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col p-4 sm:p-8">
      <Link href={back} className="mb-6 flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
        <ArrowLeft className="size-4" /> Back
      </Link>
      <div className="flex flex-1 flex-col justify-center gap-6">
        <div>
          <p className="text-sm text-slate-400" data-no-translate>
            {live.subject} — {live.class} · {live.teacher}
          </p>
          <h1 className="mt-1 text-2xl font-semibold" data-no-translate>
            {live.title}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {fmtDateTime(live.scheduled_at)} · {live.duration_minutes} min
          </p>
          {live.description && (
            <p className="mt-3 text-sm whitespace-pre-line text-slate-300" data-no-translate>
              {live.description}
            </p>
          )}
        </div>
        {live.my_role !== "observer" && (live.status === "live" || host) && <DevicePreview id={id} host={host} />}
        <div className="rounded-2xl bg-slate-900 p-5 ring-1 ring-white/10">
          {live.status === "scheduled" ? (
            host && live.can_start ? (
              minutesToStart > 15 ? (
                <p className="flex items-center gap-2 text-sm text-slate-300">
                  <CalendarClock className="size-4" /> You can start this class from 15 minutes before its time.
                </p>
              ) : (
                <Button onClick={() => void start()} disabled={starting} className="bg-red-600 text-white hover:bg-red-500">
                  <Radio /> Start class
                </Button>
              )
            ) : (
              <p className="flex items-center gap-2 text-sm text-slate-300">
                <Hourglass className="size-4" />
                {minutesToStart > 0 ? `The class starts in ${minutesToStart} min. This page updates when the teacher starts it.` : "Waiting for the teacher to start the class. This page updates automatically."}
              </p>
            )
          ) : answer?.state === "waiting" ? (
            <p className="flex items-center gap-2 text-sm text-slate-300">
              <Loader2 className="size-4 animate-spin" /> You&apos;re in the waiting room. The teacher will let you in shortly.
            </p>
          ) : answer?.state === "denied" ? (
            <p className="flex items-center gap-2 text-sm text-red-300">
              <UserX className="size-4" /> The teacher didn&apos;t let you in to this class.
            </p>
          ) : answer?.state === "admitted" ? (
            <Button onClick={() => router.push(`/classroom/${id}`)} className="bg-red-600 text-white hover:bg-red-500">
              <Play /> {host ? "Return to class" : live.my_role === "observer" ? "Observe" : "Join class"}
            </Button>
          ) : (
            <Loader2 className="size-5 animate-spin text-slate-400" />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The camera before joining, and whether to come in with the microphone and camera on.
 * The teacher can also set their camera background (spec section 32); the room starts with it.
 */
function DevicePreview({ id, host }: { id: string; host: boolean }) {
  const [choice, setChoice] = useState<RoomChoice>(() => savedChoice(id, host));
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [denied, setDenied] = useState(false);
  const userId = useCurrentUser()?.user.id ?? "";
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<BackgroundChoice | null>(null);
  const background = picked ?? (host && userId ? savedBackground(userId) : NO_BACKGROUND);
  const shown = useBackgroundStream(stream, background);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    sessionStorage.setItem(`classroom:${id}`, JSON.stringify(choice));
  }, [id, choice]);
  useEffect(() => {
    if (!choice.camera) return;
    let alive = true;
    let got: MediaStream | null = null;
    navigator.mediaDevices?.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } }).then(
      (s) => {
        got = s;
        if (alive) setStream(s);
        else s.getTracks().forEach((t) => t.stop());
      },
      () => alive && setDenied(true),
    );
    return () => {
      alive = false;
      got?.getTracks().forEach((t) => t.stop());
      setStream(null);
    };
  }, [choice.camera]);
  useEffect(() => {
    if (video.current) video.current.srcObject = shown.stream;
  }, [shown.stream]);
  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-video w-full max-w-md overflow-hidden rounded-2xl bg-slate-800 ring-1 ring-white/10">
        {choice.camera && stream ? (
          <video ref={video} autoPlay playsInline muted className="size-full -scale-x-100 object-cover" />
        ) : (
          <p className="flex size-full items-center justify-center p-4 text-center text-sm text-slate-400">{denied ? "Camera unavailable — you can still join and follow along." : "Camera is off"}</p>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Button variant={choice.mic ? "secondary" : "destructive"} size="sm" onClick={() => setChoice((c) => ({ ...c, mic: !c.mic }))}>
          {choice.mic ? <Mic /> : <MicOff />} {choice.mic ? "Microphone on" : "Microphone off"}
        </Button>
        <Button variant={choice.camera ? "secondary" : "outline"} size="sm" onClick={() => (setDenied(false), setChoice((c) => ({ ...c, camera: !c.camera, cameraByDefault: false })))}>
          {choice.camera ? <Video /> : <VideoOff />} {choice.camera ? "Camera on" : "Camera off"}
        </Button>
        {host && (
          <Button variant="secondary" size="sm" onClick={() => setPicking(true)} title="Blur or change your background">
            <Wallpaper /> Background
          </Button>
        )}
      </div>
      {shown.error && <p className="text-center text-xs text-amber-300">{BACKGROUND_FAILED}</p>}
      <LobbyCheck stream={stream} />
      {host && (
        <BackgroundPicker
          open={picking}
          onOpenChange={setPicking}
          value={background}
          onChange={(c) => {
            setPicked(c);
            if (userId) saveBackground(userId, c);
          }}
          preview={shown.stream}
          loading={shown.loading}
          error={shown.error && BACKGROUND_FAILED}
          cameraOn={choice.camera && !!stream}
        />
      )}
    </div>
  );
}

/** Adds minutes to the class; says why when that is refused. */
function useExtend(id: string) {
  const actions = useLiveActions();
  return async (minutes: number) => {
    try {
      await actions.extend(id, minutes);
      return true;
    } catch (e) {
      refused(e, "The time couldn't be added. Try again.");
      return false;
    }
  };
}

/** The room: the class's time and, for its host, the waiting room and controls. */
export function ApiRoom({ id }: { id: string }) {
  const me = useCurrentUser();
  const back = livePageFor(me?.portal);
  const { query, live } = useLiveClass(id, 10_000);
  const { answer, refusal } = useJoin(id, live);
  const extend = useExtend(id);
  const now = useNow(1_000);
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const notIn = live?.status === "scheduled" || (!!answer && answer.state !== "admitted");
  // Not started, or still waiting to be let in: that happens in the lobby.
  useEffect(() => {
    if (notIn) router.replace(`/classroom/${id}/lobby`);
  }, [notIn, id, router]);

  if (query.isPending || notIn) return <Screen icon={<Loader2 className="size-10 animate-spin text-slate-400" />} title="Opening the class…" back={back} />;
  if (!live) return <Screen icon={<ShieldAlert className="size-10 text-red-400" />} title="You can't join this class" back={back} />;
  if (live.status === "ended" || live.status === "cancelled") return <ApiEnded id={id} />;
  if (refusal === "REMOVED") return <Screen icon={<UserX className="size-10 text-red-400" />} title="You were removed from this class" back={back}>You can join again when the teacher lets you back in — this page updates automatically.</Screen>;

  const host = live.my_role === "host";
  const left = Math.max(0, Math.round((Date.parse(live.planned_end) - now) / 1000));
  const onBreak = !!live.paused_at;
  const breakLeft = live.paused_until ? Math.max(0, Math.round((Date.parse(live.paused_until) - now) / 1000)) : 0;

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3">
        <span className="flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white">
          <Radio className="size-3.5" /> LIVE
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium" data-no-translate>
            {live.title}
          </p>
          <p className="truncate text-xs text-slate-400" data-no-translate>
            {live.subject} — {live.class} · {live.teacher}
          </p>
        </div>
        <span className="text-sm text-slate-300 tabular-nums">{`Ends in ${fmtClock(left)}`}</span>
        <LinkButton size="sm" variant="outline" href={back}>
          <LogOut /> Leave
        </LinkButton>
      </header>
      <ClassTimeBar endsAt={Date.parse(live.planned_end)} now={now} onBreak={onBreak} isHost={host} planned={live.duration_minutes} added={live.extended_minutes} onExtend={extend} />
      {onBreak && (
        <p className="flex items-center justify-center gap-2 bg-amber-500/15 px-4 py-2 text-sm text-amber-200">
          <Coffee className="size-4" /> {breakLeft > 0 ? `The class is on a break — back in ${fmtClock(breakLeft)}.` : "The class is on a break."}
        </p>
      )}
      {live.recording_failed && (
        <p className="flex items-center justify-center gap-2 bg-red-500/15 px-4 py-2 text-center text-sm text-red-200">
          <ShieldAlert className="size-4 shrink-0" /> This class isn&apos;t being recorded right now. You can go on teaching. We keep trying to start the recording.
        </p>
      )}
      {answer?.token && answer.url ? (
        <ConnectedRoom key={`${answer.token.slice(-12)}-${attempt}`} id={id} live={live} url={answer.url} token={answer.token} onRejoin={() => setAttempt((n) => n + 1)} back={back} />
      ) : (
        <div className="grid flex-1 gap-4 p-4 lg:grid-cols-[1fr_22rem]">
          <div className="flex min-h-72 flex-col items-center justify-center gap-3 rounded-2xl bg-slate-900 p-6 text-center ring-1 ring-white/10">
            {answer ? (
              <>
                <VideoOff className="size-10 text-slate-500" />
                <p className="max-w-md text-sm text-slate-400">Video for live classes isn&apos;t set up on this platform yet. The class runs on time, and its teacher can manage it here, but there is no video or audio until the platform administrator adds the video service.</p>
              </>
            ) : (
              // No answer yet, which on a slow connection says nothing about the video service.
              <>
                <Loader2 className="size-10 animate-spin text-slate-400" />
                <p className="text-sm text-slate-400">Opening the class…</p>
              </>
            )}
          </div>
          {host && <HostPanel live={live} />}
        </div>
      )}
    </div>
  );
}

/** What the person chose in the lobby: their microphone and camera on or off as they come in. */
export function savedChoice(id: string, host: boolean): RoomChoice {
  try {
    const saved = JSON.parse(sessionStorage.getItem(`classroom:${id}`) ?? "null") as Partial<RoomChoice> | null;
    if (saved) return { mic: !!saved.mic, camera: !!saved.camera, cameraByDefault: !!saved.cameraByDefault };
  } catch {
    // Nothing saved: the defaults below.
  }
  return { mic: host, camera: true, cameraByDefault: !host };
}

/** The class's video room on LiveKit (Phase 6b). */
function ConnectedRoom({ id, live, url, token, onRejoin, back }: { id: string; live: LiveRow; url: string; token: string; onRejoin: () => void; back: string }) {
  const router = useRouter();
  const userId = useCurrentUser()?.user.id;
  // The teacher's last camera background comes along (spec section 32).
  const [choice] = useState<RoomChoice>(() => ({ ...savedChoice(id, live.my_role === "host"), background: live.my_role === "host" && userId ? savedBackground(userId) : undefined }));
  const room = useLiveKitRoom(url, token, choice, live.my_role === "host" || live.my_role === "observer" ? live.my_role : "member");
  const ended = room.ending === "ended";
  useEffect(() => {
    if (ended) router.replace(`/classroom/${id}/ended`);
  }, [ended, id, router]);
  if (room.ending === "removed") return <Screen icon={<UserX className="size-10 text-red-400" />} title="You were removed from this class" back={back}>You can join again when the teacher lets you back in.</Screen>;
  // Without video the class still runs: its teacher keeps the waiting room, controls and ending.
  const withoutVideo = (message: React.ReactNode) => (
    <div className="grid flex-1 gap-4 p-4 lg:grid-cols-[1fr_22rem]">
      <div className="flex min-h-72 flex-col items-center justify-center gap-3 rounded-2xl bg-slate-900 p-6 text-center ring-1 ring-white/10">{message}</div>
      {live.my_role === "host" && <HostPanel live={live} />}
    </div>
  );
  if (room.ending === "elsewhere" || room.ending === "lost") return withoutVideo(<RoomGone why={room.ending} onClose={onRejoin} />);
  if (room.state === "failed")
    return withoutVideo(
      <>
        <VideoOff className="size-10 text-red-400" />
        <h2 className="font-semibold">The class&apos;s video couldn&apos;t connect</h2>
        <p className="max-w-md text-sm text-slate-400">Check your internet connection and try again.</p>
        <Button size="sm" variant="outline" onClick={onRejoin}>
          Try again
        </Button>
      </>,
    );
  if (room.state === "connecting" && !room.me) return <Screen icon={<Loader2 className="size-10 animate-spin text-slate-400" />} title="Connecting to the class…" back={back} />;
  return (
<VideoRoom live={live} room={room} side={live.my_role === "host" ? <div className="min-h-0 flex-1 overflow-y-auto"><HostPanel live={live} /></div> : undefined} />
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The host's waiting room, controls, breaks and the way to end. */
function HostPanel({ live }: { live: LiveRow }) {
  const actions = useLiveActions();
  // The room's board, when the panel sits beside it (VideoRoom).
  const board = useContext(BoardSaveContext);
  const lobby = useLobby(live.id, true);
  const extend = useExtend(live.id);
  const [ending, setEnding] = useState(false);
  const [later, setLater] = useState(0);
  const [register, setRegister] = useState(false);
  const run = async (call: Promise<unknown>, ok?: string) => {
    try {
      await call;
      if (ok) toast.success(ok);
      await lobby.query.refetch();
    } catch (e) {
      refused(e, "That didn't work. Try again.");
    }
  };

  return (
    <aside className="space-y-4">
      <section className="rounded-2xl bg-slate-900 p-4 ring-1 ring-white/10">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Users className="size-4" /> Waiting room
          {lobby.waiting.length > 0 && <span className="rounded-full bg-amber-500/20 px-2 text-xs text-amber-200">{lobby.waiting.length}</span>}
        </h2>
        {!live.waiting_room && <p className="mt-1 text-xs text-slate-400">The waiting room is off: students come straight in.</p>}
        {lobby.waiting.length > 0 && (
          <>
            <ul className="mt-2 space-y-1.5">
              {lobby.waiting.map((w) => (
                <li key={w.user_id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate" data-no-translate>
                    {w.name}
                  </span>
                  <Button size="icon" variant="ghost" className="size-7" aria-label="Admit" onClick={() => void run(actions.admit(live.id, [w.user_id]))}>
                    <Check />
                  </Button>
                  <Button size="icon" variant="ghost" className="size-7" aria-label="Deny" onClick={() => void run(actions.deny(live.id, [w.user_id]))}>
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
            <Button size="sm" variant="outline" className="mt-2 w-full" onClick={() => void run(actions.admit(live.id), "Everyone waiting was let in")}>
              <UserCheck /> Admit all
            </Button>
          </>
        )}
        {lobby.removed.length > 0 && (
          <div className="mt-3 border-t border-white/10 pt-3">
            <p className="text-xs font-medium text-slate-400">Removed from the class</p>
            <ul className="mt-1 space-y-1">
              {lobby.removed.map((r) => (
                <li key={r.user_id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate" data-no-translate>
                    {r.name}
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => void run(actions.allowBack(live.id, r.user_id), "They can join again")}>
                    Let back in
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      <section className="space-y-3 rounded-2xl bg-slate-900 p-4 ring-1 ring-white/10">
        <h2 className="text-sm font-semibold">Class controls</h2>
        <label className="flex items-center justify-between gap-3 text-sm">
          Students can turn on video
          <Switch checked={live.allow_video} onCheckedChange={(v) => void run(actions.controls(live.id, { allow_video: v }))} />
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          Students can unmute
          <Switch checked={live.allow_unmute} onCheckedChange={(v) => void run(actions.controls(live.id, { allow_unmute: v }))} />
        </label>
        <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
          {live.paused_at ? (
            <Button size="sm" onClick={() => void run(actions.resume(live.id), "The class has resumed")}>
              <Play /> Resume
            </Button>
          ) : (
            [5, 10, 15].map((m) => (
              <Button key={m} size="sm" variant="outline" onClick={() => void run(actions.pause(live.id, m), "The class is on a break")}>
                <Coffee /> {`${m} min break`}
              </Button>
            ))
          )}
        </div>
        <p className="text-xs text-slate-400">A break moves the class&apos;s end back by its length, and doesn&apos;t count towards anyone&apos;s attendance.</p>
        <div className="space-y-2 border-t border-white/10 pt-3">
          <p className="text-sm">Add time to this class</p>
          <AddTime planned={live.duration_minutes} added={live.extended_minutes} onExtend={extend} />
        </div>
      </section>
      <section className="space-y-2 rounded-2xl bg-slate-900 p-4 ring-1 ring-white/10">
        <Button size="sm" variant="outline" className="w-full" onClick={() => setRegister(true)}>
          <ClipboardList /> Attendance so far
        </Button>
        <Button size="sm" variant="outline" className="w-full" onClick={() => setLater((n) => n + 1)}>
          <CalendarClock /> End and continue later
        </Button>
        <Button size="sm" className="w-full bg-red-600 text-white hover:bg-red-500" onClick={() => setEnding(true)}>
          End class
        </Button>
      </section>
      {ending && <EndClassDialog live={live} board={board} onClose={() => setEnding(false)} />}
      {later > 0 && <ContinueLaterDialog key={later} live={live} board={board} onClose={() => setLater(0)} />}
      {register && <AttendanceDialog live={live} onClose={() => setRegister(false)} />}
    </aside>
  );
}

/** "Save the whiteboard as a flip chart" at the end of class (spec section 32). The pages go to the course either way. */
function KeepChart({ board, keep, onKeep }: { board: BoardSave | null; keep: boolean; onKeep: (keep: boolean) => void }) {
  if (!board?.hasContent) return null;
  return (
    <label className="flex items-start gap-2 text-sm">
      <Checkbox checked={keep} onCheckedChange={(c) => onKeep(!!c)} className="mt-0.5" />
      <span>
        {board.chartTitle ? `Save changes to the flip chart “${board.chartTitle}”` : "Save the whiteboard as a flip chart for reuse"}
        <span className="block text-xs text-muted-foreground">Keeps every page editable in Live Classes → Flip charts. The pages are also added to the course as images either way.</span>
      </span>
    </label>
  );
}

/** Ends the class for everyone, saving the whiteboard to the course first. */
function EndClassDialog({ live, board, onClose }: { live: LiveRow; board: BoardSave | null; onClose: () => void }) {
  const actions = useLiveActions();
  const router = useRouter();
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  // A second try after a refusal doesn't save the board twice.
  const saved = useRef(false);
  const end = async () => {
    setBusy(true);
    if (!saved.current) saved.current = (await board?.save(keep)) ?? false;
    try {
      await actions.end(live.id, saved.current);
      if (saved.current) board?.done();
      router.push(`/classroom/${live.id}/ended`);
    } catch (e) {
      refused(e, "The class couldn't end.");
      setBusy(false);
      onClose();
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>End this class for everyone?</DialogTitle>
          <DialogDescription>Everyone leaves the room and attendance is summed up.{board?.hasContent ? " The whiteboard's pages are added to the course." : ""}</DialogDescription>
        </DialogHeader>
        <KeepChart board={board} keep={keep} onKeep={setKeep} />
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button className="bg-red-600 text-white hover:bg-red-500" disabled={busy} onClick={() => void end()}>
            {busy && <Loader2 className="animate-spin" />} End class
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Ends this sitting as a part and schedules the next one, for the same students. */
function ContinueLaterDialog({ live, board, onClose }: { live: LiveRow; board: BoardSave | null; onClose: () => void }) {
  const actions = useLiveActions();
  const router = useRouter();
  const [initial] = useState(() => new Date(Date.now() + 24 * 3600_000));
  const [date, setDate] = useState(`${initial.getFullYear()}-${pad(initial.getMonth() + 1)}-${pad(initial.getDate())}`);
  const [time, setTime] = useState(`${pad(new Date(live.scheduled_at).getHours())}:${pad(new Date(live.scheduled_at).getMinutes())}`);
  const [length, setLength] = useState(live.duration_minutes);
  const [busy, setBusy] = useState(false);
  const [keep, setKeep] = useState(true);
  const saved = useRef(false);
  const submit = async () => {
    const at = new Date(`${date}T${time}`);
    if (Number.isNaN(at.getTime()) || at.getTime() < Date.now()) return toast.error("Pick a time in the future");
    setBusy(true);
    if (!saved.current) saved.current = (await board?.save(keep)) ?? false;
    try {
      await actions.continueLater(live.id, at.toISOString(), length, saved.current);
      if (saved.current) board?.done();
      toast.success("The next part is scheduled", { description: "Students have been told when it is." });
      router.push(`/classroom/${live.id}/ended`);
    } catch (e) {
      refused(e, "The next part couldn't be scheduled.");
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>End and continue later</DialogTitle>
          <DialogDescription>This class ends now as a part, and the next part is scheduled for the same students.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date" htmlFor="cld" required>
            <Input id="cld" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Start time" htmlFor="clt" required>
            <Input id="clt" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
          <Field label="Minutes" htmlFor="cll" required>
            <Input id="cll" type="number" min={10} max={360} step={5} value={length} onChange={(e) => setLength(Number(e.target.value) || 0)} />
          </Field>
        </div>
        <KeepChart board={board} keep={keep} onKeep={setKeep} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            End and schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** After the class: what happened, and its register for the host and staff. */
export function ApiEnded({ id }: { id: string }) {
  const me = useCurrentUser();
  const back = livePageFor(me?.portal);
  const { live } = useLiveClass(id, 60_000);
  const [register, setRegister] = useState(false);
  const staff = live && live.my_role !== "member";
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center p-6 text-center">
      <Check className="size-10 text-emerald-400" />
      <h1 className="mt-3 text-xl font-semibold">{live?.status === "cancelled" ? "This class was cancelled" : "This class has ended"}</h1>
      {live && (
        <p className="mt-1 text-sm text-slate-400">
          <span data-no-translate>{live.title}</span>
          {live.ended_at && ` · ${fmtDateTime(live.ended_at)}`}
        </p>
      )}
      <div className={cn("mt-6 flex flex-wrap justify-center gap-2")}>
        {staff && live.status === "ended" && (
          <Button variant="outline" onClick={() => setRegister(true)}>
            <ClipboardList /> Attendance
          </Button>
        )}
        <LinkButton href={back}>Back to Live Classes</LinkButton>
      </div>
      {register && live && <AttendanceDialog live={live} onClose={() => setRegister(false)} />}
    </div>
  );
}
