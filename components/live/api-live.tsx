"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BarChart3, CalendarClock, CalendarPlus, ClipboardList, Film, Loader2, Radio, VideoOff, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { LinkButton } from "@/components/common/link-button";
import { StatusBadge } from "@/components/common/status-badge";
import { Field } from "@/components/forms/field";
import { DataTable } from "@/components/tables/data-table";
import { PageLoading } from "@/components/api/load-state";
import { useSessionEditable } from "@/components/academic/session-banner";
import { ApiError } from "@/lib/api/client";
import { useApiCourses } from "@/lib/api/courses";
import { useLiveActions, useLiveAttendance, useLiveClasses, type LiveInput, type LiveRow } from "@/lib/api/live";
import { loadState } from "@/lib/sources/load";
import { useCurrentUser, useScope } from "@/lib/session";
import { useNow } from "@/lib/use-now";
import { fmtDateTime } from "@/lib/helpers";
import { cn } from "@/lib/utils";

/**
 * Live classes on the server (spec sections 31 to 33): the list everyone
 * sees (a student their classes', a teacher their own, school staff every
 * class), scheduling and changing classes, and each class's attendance.
 */

/** The server's reason, or the fallback. */
export function refused(e: unknown, fallback: string) {
  const why = e instanceof ApiError ? (e.details[0]?.messages?.[0] ?? e.message) : undefined;
  toast.error(why || fallback);
}

/** Classes can be started from 15 minutes before their time. */
const START_EARLY_MS = 15 * 60_000;

/** What a class is right now: a scheduled class that is due is "due"; one whose time passed unstarted is "missed". */
export function liveNow(l: LiveRow, now: number): "scheduled" | "due" | "missed" | "live" | "ended" | "cancelled" {
  if (l.status !== "scheduled") return l.status as "live" | "ended" | "cancelled";
  const start = Date.parse(l.scheduled_at);
  if (now > Date.parse(l.planned_end)) return "missed";
  if (now >= start - START_EARLY_MS) return "due";
  return "scheduled";
}

function StateBadge({ l, now }: { l: LiveRow; now: number }) {
  const state = liveNow(l, now);
  if (state === "due") {
    const mins = Math.round((Date.parse(l.scheduled_at) - now) / 60_000);
    return (
      <StatusBadge tone="amber" className="whitespace-nowrap">
        {mins > 0 ? `Starts in ${mins} min` : "Due now"}
      </StatusBadge>
    );
  }
  if (state === "missed") return <StatusBadge tone="gray">Not held</StatusBadge>;
  if (state === "live" && l.paused_at) return <StatusBadge tone="amber">On a break</StatusBadge>;
  return <StatusBadge status={state} />;
}

/**
 * The session's live classes; with `courseId`, one course's (its Live Classes
 * tab). Staff who schedule classes get the button to schedule one.
 */
export function ApiLiveClasses({ courseId }: { courseId?: string }) {
  const me = useCurrentUser();
  const { schoolId, sessionId } = useScope();
  const editable = useSessionEditable();
  const { query, rows, meta } = useLiveClasses(courseId);
  const actions = useLiveActions();
  const router = useRouter();
  const now = useNow(15_000);
  const canSchedule = editable && !!me?.can("live_classes.schedule") && me?.portal !== "student";
  const courses = useApiCourses(schoolId, canSchedule ? sessionId : null);
  const [scheduling, setScheduling] = useState(0);
  const [changing, setChanging] = useState<LiveRow | null>(null);
  const [cancelling, setCancelling] = useState<LiveRow | null>(null);
  const [register, setRegister] = useState<LiveRow | null>(null);
  const state = loadState(true, query);
  const staff = rows.some((l) => l.my_role !== "member");

  const start = async (l: LiveRow) => {
    try {
      await actions.start(l.id);
      router.push(`/classroom/${l.id}/lobby`);
    } catch (e) {
      refused(e, "The class couldn't start.");
    }
  };

  return (
    <div className="space-y-4">
      {canSchedule && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setScheduling((n) => n + 1)} disabled={!courseId && (courses.isPending || !(courses.data?.length ?? 0))}>
            <CalendarPlus /> Schedule live class
          </Button>
        </div>
      )}
      {meta && !meta.video_ready && staff && (
        <p className="flex items-start gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
          <VideoOff className="mt-0.5 size-4 shrink-0" />
          <span>Video for live classes isn&apos;t set up on this platform yet. Classes can be scheduled and started, and students can wait in the lobby, but there is no video or audio until the platform administrator adds the video service.</span>
        </p>
      )}
      {state.pending ? (
        <PageLoading state={state} />
      ) : (
        <DataTable
          rows={rows}
          search={(l) => `${l.title} ${l.description ?? ""} ${l.subject} ${l.class} ${l.teacher}`}
          initialSort={{ key: "when", dir: "desc" }}
          filters={[
            {
              key: "status",
              label: "Statuses",
              options: [
                ["due", "Due now"],
                ["scheduled", "Scheduled"],
                ["live", "Live"],
                ["ended", "Ended"],
                ["missed", "Not held"],
                ["cancelled", "Cancelled"],
              ].map(([value, label]) => ({ value: value!, label: label! })),
              predicate: (l, v) => liveNow(l, now) === v,
            },
          ]}
          emptyTitle="No live classes"
          columns={[
            { key: "when", header: "When", sort: (l) => l.scheduled_at, cell: (l) => <span className="whitespace-nowrap tabular-nums">{fmtDateTime(l.scheduled_at)}</span> },
            {
              key: "title",
              header: "Class",
              sort: (l) => l.title,
              cell: (l) => (
                <div>
                  <p className="font-medium" data-no-translate>
                    {l.title}
                  </p>
                  <p className="text-xs text-muted-foreground" data-no-translate>
                    {l.subject} — {l.class}
                  </p>
                  {l.description && (
                    <p className="line-clamp-1 max-w-md text-xs whitespace-normal text-muted-foreground" data-no-translate>
                      {l.description}
                    </p>
                  )}
                </div>
              ),
            },
            { key: "teacher", header: "Teacher", cell: (l) => <span data-no-translate>{l.teacher}</span> },
            { key: "dur", header: "Duration", cell: (l) => `${l.duration_minutes} min` },
            { key: "status", header: "Status", sort: (l) => liveNow(l, now), cell: (l) => <StateBadge l={l} now={now} /> },
            {
              key: "act",
              header: "",
              className: "text-right",
              cell: (l) => {
                const s = liveNow(l, now);
                const change = l.can_change && s !== "missed" && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => setChanging(l)}>
                      <CalendarClock /> Reschedule
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setCancelling(l)} aria-label="Cancel class">
                      <XCircle />
                    </Button>
                  </>
                );
                return (
                  <div className="flex justify-end gap-2">
                    {s === "live" && (
                      <LinkButton size="sm" href={`/classroom/${l.id}/lobby`} className="bg-red-600 text-white hover:bg-red-500">
                        {l.my_role === "host" ? "Return to class" : l.my_role === "observer" ? "Observe" : "Join"}
                      </LinkButton>
                    )}
                    {s === "due" &&
                      (l.can_start ? (
                        <Button size="sm" onClick={() => void start(l)}>
                          <Radio /> Start class
                        </Button>
                      ) : (
                        <LinkButton size="sm" variant="outline" href={`/classroom/${l.id}/lobby`}>
                          Open lobby
                        </LinkButton>
                      ))}
                    {s === "missed" && l.can_change && (
                      <Button size="sm" variant="outline" onClick={() => setChanging(l)}>
                        <CalendarClock /> Reschedule
                      </Button>
                    )}
                    {(s === "scheduled" || s === "due") && change}
                    {s === "ended" && l.recording?.status === "ready" && (
                      <LinkButton size="sm" variant="outline" href={`/recordings/${l.recording.id}`}>
                        <Film /> Recording
                      </LinkButton>
                    )}
                    {s === "ended" && l.recording?.status === "processing" && (
                      <span className="inline-flex items-center gap-1.5 self-center text-xs text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin" /> Processing recording
                      </span>
                    )}
                    {l.my_role !== "member" && (s === "live" || s === "ended") && (
                      <Button size="sm" variant="outline" onClick={() => setRegister(l)}>
                        <ClipboardList /> Attendance
                      </Button>
                    )}
                    {l.my_role !== "member" && s === "ended" && (
                      <LinkButton size="sm" variant="ghost" href={`/live-report/${l.id}`}>
                        <BarChart3 /> Report
                      </LinkButton>
                    )}
                  </div>
                );
              },
            },
          ]}
        />
      )}
      {scheduling > 0 && <ScheduleDialog key={`new-${scheduling}`} courses={(courses.data ?? []).map((c) => ({ id: c.id, title: c.title }))} courseId={courseId} onClose={() => setScheduling(0)} />}
      {changing && <ScheduleDialog key={changing.id} courses={[]} live={changing} onClose={() => setChanging(null)} />}
      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(null)}
        title="Cancel this live class?"
        description="Students are told it was cancelled. A cancelled class can't be started again; schedule a new one instead."
        confirmLabel="Cancel class"
        destructive
        onConfirm={async () => {
          if (!cancelling) return;
          try {
            await actions.cancel(cancelling.id);
            toast.success("Live class cancelled");
          } catch (e) {
            refused(e, "The class couldn't be cancelled.");
          }
          setCancelling(null);
        }}
      />
      {register && <AttendanceDialog live={register} onClose={() => setRegister(null)} />}
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const dateValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timeValue = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const QUICK_LENGTHS = [30, 45, 60, 90, 120];
const fmtLength = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);

/** Schedule a class, or change one that hasn't started (`live`). Students are told. */
export function ScheduleDialog({ courses, courseId, live, onClose }: { courses: { id: string; title: string }[]; courseId?: string; live?: LiveRow; onClose: () => void }) {
  const actions = useLiveActions();
  const router = useRouter();
  const me = useCurrentUser();
  // Only a course's own teacher hosts it, so only they can start it at once.
  const canStart = !live && me?.portal === "teacher" && me.can("live_classes.start");
  const [startNow, setStartNow] = useState(false);
  const [initial] = useState(() => {
    if (live && Date.parse(live.scheduled_at) > Date.now()) return new Date(live.scheduled_at);
    const d = new Date(Date.now() + 60 * 60_000);
    d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
    return d;
  });
  const [course, setCourse] = useState(courseId ?? (courses.length === 1 ? courses[0]!.id : ""));
  const [title, setTitle] = useState(live?.title ?? "");
  const [description, setDescription] = useState(live?.description ?? "");
  const [date, setDate] = useState(() => dateValue(initial));
  const [time, setTime] = useState(() => timeValue(initial));
  const [length, setLength] = useState(live?.duration_minutes ?? 60);
  const [waitingRoom, setWaitingRoom] = useState(live?.waiting_room ?? false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!live && !course) return setErr("Choose a course");
    if (title.trim().length < 3) return setErr("Enter a topic");
    const at = new Date(`${date}T${time}`);
    if (!startNow && (!date || !time || Number.isNaN(at.getTime()))) return setErr("Pick a date and start time");
    if (length < 10) return setErr("A live class must be at least 10 minutes");
    if (length > 360) return setErr("A live class can be at most 6 hours");
    if (!startNow && at.getTime() < Date.now() - 60_000) return setErr(canStart ? "That time is in the past. To begin straight away, choose Start now." : "That time is in the past");
    const details = { title: title.trim(), description: description.trim() || null, duration_minutes: length, waiting_room: waitingRoom };
    setBusy(true);
    try {
      if (startNow) {
        const id = await actions.startNow(course, details);
        toast.success("Class started — students have been notified");
        onClose();
        return router.push(`/classroom/${id}/lobby`);
      }
      const input: LiveInput = { ...details, scheduled_at: at.toISOString() };
      if (live) {
        await actions.change(live.id, input);
        const moved = Date.parse(live.scheduled_at) !== at.getTime() || live.duration_minutes !== length;
        toast.success(moved ? "Live class rescheduled" : "Live class updated", { description: moved ? "Students have been told the new time." : undefined });
      } else {
        await actions.schedule(course, input);
        toast.success("Live class scheduled", { description: "Students have been notified." });
      }
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.details[0]?.messages?.[0]) setErr(e.details[0].messages[0]);
      else refused(e, "The class couldn't be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{live ? "Change live class" : "Schedule live class"}</DialogTitle>
          <DialogDescription>{live ? "Change the topic, time or length before the class starts. If the time changes, students are told the new time." : startNow ? "The class opens straight away for its full length, and students are told it has started." : "Students in the class are notified immediately and again when the class starts."}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-6">
          {canStart && (
            <div className="flex flex-wrap gap-2 sm:col-span-6" role="group" aria-label="When">
              <Button type="button" size="sm" variant={startNow ? "outline" : "secondary"} aria-pressed={!startNow} onClick={() => (setStartNow(false), setErr(null))}>
                <CalendarClock /> Schedule for later
              </Button>
              <Button type="button" size="sm" variant={startNow ? "secondary" : "outline"} aria-pressed={startNow} onClick={() => (setStartNow(true), setErr(null))}>
                <Radio /> Start now
              </Button>
            </div>
          )}
          {!live && !courseId && (
            <Field label="Course" className="sm:col-span-6" required>
              <AppSelect value={course} onChange={(v) => (setCourse(v), setErr(null))} options={courses.map((c) => ({ value: c.id, label: c.title }))} placeholder="Select course" />
            </Field>
          )}
          <Field label="Topic" htmlFor="alt" className="sm:col-span-6" required>
            <Input id="alt" value={title} onChange={(e) => (setTitle(e.target.value), setErr(null))} placeholder="e.g. Introduction to Networking" maxLength={190} />
          </Field>
          <Field label="Description" htmlFor="ald" className="sm:col-span-6" hint="What the class covers and anything students should prepare. Shown to students before they join.">
            <Textarea id="ald" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
          </Field>
          {!startNow && (
          <>
          <Field label="Date" htmlFor="aldate" className="sm:col-span-3" required>
            <Input id="aldate" type="date" value={date} onChange={(e) => (setDate(e.target.value), setErr(null))} />
          </Field>
          <Field label="Start time" htmlFor="alstart" className="sm:col-span-3" required>
            <Input id="alstart" type="time" step={300} value={time} onChange={(e) => (setTime(e.target.value), setErr(null))} />
          </Field>
          </>
          )}
          <div className="flex flex-wrap items-center gap-1.5 sm:col-span-6">
            <span className="mr-1 text-xs text-muted-foreground">Length:</span>
            {QUICK_LENGTHS.map((m) => (
              <button key={m} type="button" onClick={() => (setLength(m), setErr(null))} className={cn("rounded-full border px-2.5 py-0.5 text-xs hover:bg-muted", length === m && "border-primary bg-primary/10 text-primary")}>
                {fmtLength(m)}
              </button>
            ))}
            <Input type="number" min={10} max={360} step={5} value={length} onChange={(e) => (setLength(Number(e.target.value) || 0), setErr(null))} className="ml-auto h-8 w-24" aria-label="Length in minutes" />
            <span className="text-xs text-muted-foreground">min</span>
          </div>
          <label className="flex items-center justify-between gap-3 text-sm sm:col-span-6">
            <span>
              Waiting room
              <span className="block text-xs text-muted-foreground">Admit students manually when they join.</span>
            </span>
            <Switch checked={waitingRoom} onCheckedChange={setWaitingRoom} />
          </label>
          {err && <p className="text-sm text-destructive sm:col-span-6">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {live ? "Save changes" : startNow ? "Start class" : "Schedule"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const STATUS_LABEL: Record<string, string> = { present: "Present", late: "Late", absent: "Absent", excused: "Excused", not_joined: "Not joined yet" };

/** Each registered student's attendance: final once the class ends, so far while it runs. */
export function AttendanceDialog({ live, onClose }: { live: LiveRow; onClose: () => void }) {
  const { query, rows, meta } = useLiveAttendance(live.id, true);
  const state = loadState(true, query);
  const came = rows.filter((r) => r.status === "present" || r.status === "late").length;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Attendance</DialogTitle>
          <DialogDescription>
            <span data-no-translate>{live.title}</span> · {fmtDateTime(live.scheduled_at)}
          </DialogDescription>
        </DialogHeader>
        {state.pending ? (
          <PageLoading state={state} />
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {meta?.final ? `${came} of ${rows.length} students attended.` : `${came} of ${rows.length} students have joined so far. The register is final when the class ends.`}
              {!!meta?.break_minutes && ` Breaks (${meta.break_minutes} min) don't count towards anyone's time.`}
            </p>
            <DataTable
              rows={rows.map((r) => ({ ...r, id: r.student.id }))}
              search={(r) => `${r.student.name} ${r.student.student_number}`}
              initialSort={{ key: "name", dir: "asc" }}
              emptyTitle="No students are registered for this course"
              columns={[
                { key: "name", header: "Student", sort: (r) => r.student.name, cell: (r) => <span data-no-translate>{r.student.name}</span> },
                { key: "number", header: "Student ID", cell: (r) => <span className="tabular-nums">{r.student.student_number}</span> },
                { key: "status", header: "Status", sort: (r) => r.status, cell: (r) => <StatusBadge status={r.status === "not_joined" ? "pending" : r.status}>{STATUS_LABEL[r.status] ?? r.status}</StatusBadge> },
                { key: "minutes", header: "Minutes", sort: (r) => r.minutes, cell: (r) => <span className="tabular-nums">{r.minutes}</span> },
                { key: "join", header: "First joined", cell: (r) => (r.join_time ? fmtDateTime(r.join_time) : "—") },
                { key: "leave", header: "Last left", cell: (r) => (r.leave_time ? fmtDateTime(r.leave_time) : "—") },
              ]}
            />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
