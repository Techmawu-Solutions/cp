"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field } from "@/components/forms/field";
import { PageLoading } from "@/components/api/load-state";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { ApiError } from "@/lib/api/client";
import { useCalendar, type SchoolEventInput, type SchoolEventKind } from "@/lib/api/calendar";
import { usesApi } from "@/lib/api/mode";
import { loadState } from "@/lib/sources/load";
import { useSchoolData } from "@/lib/queries";
import { useCurrentUser, useMyStudent, useMyTeacher, useScope } from "@/lib/session";
import { fmtTime } from "@/lib/helpers";
import { cn } from "@/lib/utils";

type Kind = "live" | "assessment" | "session" | "event" | "holiday" | "exam";
interface CalEvent {
  id: string;
  date: Date;
  title: string;
  kind: Kind;
  href?: string;
  time?: string;
  /** Words the school wrote (a school event's name): never translated (spec section 50.2). */
  own?: boolean;
  /** A school event the reader may change (on the server). */
  editable?: { id: string } & SchoolEventInput;
}

const KIND: Record<Kind, { label: string; cls: string; dot: string }> = {
  live: { label: "Live class", cls: "bg-red-500/12 text-red-700 dark:text-red-300", dot: "bg-red-500" },
  assessment: { label: "Deadline", cls: "bg-violet-500/12 text-violet-700 dark:text-violet-300", dot: "bg-violet-500" },
  session: { label: "Session dates", cls: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300", dot: "bg-emerald-500" },
  event: { label: "School event", cls: "bg-blue-500/12 text-blue-700 dark:text-blue-300", dot: "bg-blue-500" },
  holiday: { label: "Holiday", cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300", dot: "bg-amber-500" },
  exam: { label: "Examinations", cls: "bg-pink-500/12 text-pink-700 dark:text-pink-300", dot: "bg-pink-500" },
};

/** Calendar (spec section 42): live classes, deadlines, session dates and school events, scoped to the user. */
export default function CalendarPage() {
  return usesApi("school") ? <ApiCalendar /> : <DemoCalendar />;
}

/** The demo's calendar, from the in-browser data. */
function DemoCalendar() {
  const d = useSchoolData();
  const me = useCurrentUser();
  const teacher = useMyTeacher();
  const student = useMyStudent();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState(() => new Date());

  const events = useMemo<CalEvent[]>(() => {
    // Teachers see their own courses; students see what they're registered for; admins see everything.
    const courseIds = new Set(
      me?.portal === "teacher"
        ? d.courses.filter((c) => c.teacherId === teacher?.id).map((c) => c.id)
        : me?.portal === "student"
          ? d.courses.filter((c) => d.enrollments.some((e) => e.studentId === student?.id && e.classId === c.classId && e.subjectId === c.subjectId)).map((c) => c.id)
          : d.courses.map((c) => c.id),
    );
    const base = me?.portal === "student" ? "/student" : me?.portal === "teacher" ? "/teacher" : "/school";
    const out: CalEvent[] = [];
    d.liveSessions.filter((l) => courseIds.has(l.courseId) && l.status !== "cancelled").forEach((l) => out.push({ id: l.id, date: new Date(l.scheduledAt), time: fmtTime(l.scheduledAt), title: `${d.byId.subject.get(l.subjectId)?.name} ${d.byId.class.get(l.classId)?.name}: ${l.title}`, kind: "live", href: l.recordingId ? `/recordings/${l.recordingId}` : `/classroom/${l.id}/lobby` }));
    d.assessments.filter((a) => courseIds.has(a.courseId) && a.status !== "draft").forEach((a) => out.push({ id: a.id, date: new Date(a.dueDate), title: `${a.title} due (${d.byId.subject.get(a.subjectId)?.code} ${d.byId.class.get(a.classId)?.name})`, kind: "assessment", href: `${base}/assessments/${a.id}` }));
    d.session.sessions.forEach((s) => {
      const y = d.session.years.find((x) => x.id === s.academicYearId)?.name;
      out.push({ id: `${s.id}-s`, date: new Date(s.startDate), title: `${y} ${s.name} begins`, kind: "session" });
      out.push({ id: `${s.id}-e`, date: new Date(s.endDate), title: `${y} ${s.name} ends`, kind: "session" });
    });
    d.events.forEach((e) => out.push({ id: e.id, date: new Date(e.date), title: e.title, kind: e.kind, own: true }));
    return out.sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [d, me, teacher, student]);

  if (!d.schoolId) return <EmptyState title="The calendar belongs to a school" description="Open a school workspace to see its calendar." className="mt-10" />;

  return (
    <>
      <PageHeader title="Calendar" description="Live classes, deadlines, session dates and school events." />
      <CalendarView month={month} setMonth={setMonth} selected={selected} setSelected={setSelected} events={events} kinds={Object.keys(KIND) as Kind[]} />
    </>
  );
}

const gridOf = (month: Date) => ({ start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) });

/** The month grid and the chosen day's list. */
function CalendarView({
  month,
  setMonth,
  selected,
  setSelected,
  events,
  kinds,
  onEdit,
  loading,
}: {
  month: Date;
  setMonth: (m: Date) => void;
  selected: Date;
  setSelected: (d: Date) => void;
  events: CalEvent[];
  kinds: Kind[];
  onEdit?: (e: NonNullable<CalEvent["editable"]>) => void;
  /** The days on screen are still being read from the server. */
  loading?: boolean;
}) {
  const days = eachDayOfInterval(gridOf(month));
  const on = (day: Date) => events.filter((e) => isSameDay(e.date, day));
  const today = new Date();

  return (
    <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_340px]">
        <Card className="gap-0 p-0">
          <div className="flex items-center gap-2 border-b p-3">
            <Button variant="ghost" size="icon-sm" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">
              <ChevronLeft />
            </Button>
            <h2 className="min-w-40 text-center font-semibold">{format(month, "MMMM yyyy")}</h2>
            <Button variant="ghost" size="icon-sm" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
              <ChevronRight />
            </Button>
            {loading && (
              <span role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                Loading…
              </span>
            )}
            <Button variant="outline" size="sm" className="ml-auto" onClick={() => (setMonth(startOfMonth(today)), setSelected(today))}>
              Today
            </Button>
          </div>
          <div className="grid grid-cols-7 border-b text-center text-xs font-medium text-muted-foreground">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => (
              <div key={x} className="py-2">
                {x}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const evs = on(day);
              return (
                <button
                  key={day.toISOString()}
                  onClick={() => setSelected(day)}
                  className={cn("min-h-16 border-r border-b p-1 text-left align-top transition-colors hover:bg-muted/50 sm:min-h-24 sm:p-1.5 [&:nth-child(7n)]:border-r-0", !isSameMonth(day, month) && "bg-muted/30 text-muted-foreground", isSameDay(day, selected) && "bg-accent")}
                >
                  <span className={cn("inline-flex size-6 items-center justify-center rounded-full text-xs", isSameDay(day, today) && "bg-primary font-semibold text-primary-foreground")}>{format(day, "d")}</span>
                  <div className="mt-0.5 hidden space-y-0.5 sm:block">
                    {evs.slice(0, 3).map((e) => (
                      <div key={e.id} className={cn("truncate rounded px-1 text-[10px] leading-4", KIND[e.kind].cls)}>
                        {e.time && `${e.time} `}
                        {e.own ? <span data-no-translate>{e.title}</span> : e.title}
                      </div>
                    ))}
                    {evs.length > 3 && <div className="px-1 text-[10px] text-muted-foreground">+{evs.length - 3} more</div>}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-0.5 sm:hidden">
                    {evs.slice(0, 4).map((e) => (
                      <span key={e.id} className={cn("size-1.5 rounded-full", KIND[e.kind].dot)} />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{format(selected, "EEEE d MMMM")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {on(selected).length === 0 && <p className="text-sm text-muted-foreground">Nothing scheduled.</p>}
              {on(selected).map((e) => {
                const body = (
                  <div className="flex gap-2 rounded-lg border p-2.5">
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", KIND[e.kind].dot)} />
                    <div className="min-w-0">
                      <p className="text-sm" data-no-translate={e.own || undefined}>
                        {e.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {KIND[e.kind].label}
                        {e.time && ` · ${e.time}`}
                      </p>
                    </div>
                  </div>
                );
                if (e.editable && onEdit) {
                  const ev = e.editable;
                  return (
                    <div key={e.id} className="flex items-start gap-1">
                      <div className="min-w-0 flex-1">{body}</div>
                      <Button variant="ghost" size="icon-sm" onClick={() => onEdit(ev)} aria-label="Change event" title="Change event">
                        <Pencil />
                      </Button>
                    </div>
                  );
                }
                return e.href ? (
                  <Link key={e.id} href={e.href} className="block hover:opacity-80">
                    {body}
                  </Link>
                ) : (
                  <div key={e.id}>{body}</div>
                );
              })}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="grid grid-cols-2 gap-2 text-xs">
              {kinds.map((k) => (
                <span key={k} className="flex items-center gap-2">
                  <span className={cn("size-2 rounded-full", KIND[k].dot)} /> {KIND[k].label}
                </span>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

const EVENT_KINDS: { value: SchoolEventKind; label: string }[] = [
  { value: "event", label: "School event" },
  { value: "holiday", label: "Holiday" },
  { value: "exam", label: "Examinations" },
];

/**
 * The calendar on the server: session dates and the school's own events for
 * everyone, deadlines for whoever they concern. Staff who manage the
 * calendar add, change and remove the school's events. Live classes join it
 * when they move to the server.
 */
function ApiCalendar() {
  const me = useCurrentUser();
  const { schoolId } = useScope();
  const editableSession = useSessionEditable();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState(() => new Date());
  const [editing, setEditing] = useState<(Partial<SchoolEventInput> & { id?: string }) | null>(null);
  const grid = gridOf(month);
  const cal = useCalendar(format(grid.start, "yyyy-MM-dd"), format(grid.end, "yyyy-MM-dd"));
  const data = cal.query.data?.data;
  const canManage = cal.canManage && editableSession;
  const base = me?.portal === "student" ? "/student" : me?.portal === "teacher" ? "/teacher" : me?.portal === "school" ? "/school" : null;

  const events = useMemo<CalEvent[]>(() => {
    if (!data) return [];
    const out: CalEvent[] = [];
    data.sessions.forEach((s) => out.push({ id: `${s.id}-${s.edge}`, date: parseISO(s.date), title: s.edge === "start" ? `${s.year} ${s.name} begins` : `${s.year} ${s.name} ends`, kind: "session" }));
    data.events.forEach((e) => {
      const kind = e.kind as SchoolEventKind;
      out.push({ id: e.id, date: parseISO(e.date), title: e.title, kind, own: true, editable: { id: e.id, title: e.title, date: e.date, kind } });
    });
    data.deadlines.forEach((a) => out.push({ id: a.id, date: new Date(a.due_at), time: fmtTime(a.due_at), title: `${a.title} due (${a.subject_code} ${a.class_name})`, kind: "assessment", href: base ? `${base}/assessments/${a.id}` : undefined }));
    // A teacher's topic: their own words, so never translated.
    data.live.forEach((l) => out.push({ id: l.id, date: new Date(l.scheduled_at), time: fmtTime(l.scheduled_at), title: `${l.subject_code} ${l.class_name}: ${l.title}`, kind: "live", own: true, href: `/classroom/${l.id}/lobby` }));
    return out.sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [data, base]);

  if (!schoolId) return <EmptyState title="The calendar belongs to a school" description="Open a school workspace to see its calendar." className="mt-10" />;
  const state = loadState(true, cal.query);

  return (
    <>
      <PageHeader title="Calendar" description="Live classes, deadlines, session dates and school events." />
      <SessionBanner />
      {canManage && (
        <div className="mb-4 flex justify-end">
          <Button size="sm" onClick={() => setEditing({ date: format(selected, "yyyy-MM-dd"), kind: "event" })}>
            <Plus /> Add school event
          </Button>
        </div>
      )}
      {state.error ? (
        <PageLoading state={state} />
      ) : (
        <CalendarView month={month} setMonth={setMonth} selected={selected} setSelected={setSelected} events={events} kinds={["live", "assessment", "session", "event", "holiday", "exam"]} onEdit={canManage ? (e) => setEditing(e) : undefined} loading={state.pending} />
      )}
      <EventDialog key={editing ? (editing.id ?? `new-${editing.date}`) : "closed"} editing={editing} onClose={() => setEditing(null)} cal={cal} />
    </>
  );
}

function refused(e: unknown, fallback: string) {
  const why = e instanceof ApiError ? (e.details[0]?.messages?.[0] ?? e.message) : undefined;
  toast.error(why || fallback);
}

/** Adds a school event, or changes or removes one. Keyed by the page, so each opening starts from what it was given. */
function EventDialog({ editing, onClose, cal }: { editing: (Partial<SchoolEventInput> & { id?: string }) | null; onClose: () => void; cal: ReturnType<typeof useCalendar> }) {
  const [title, setTitle] = useState(editing?.title ?? "");
  const [date, setDate] = useState(editing?.date ?? "");
  const [kind, setKind] = useState<SchoolEventKind>(editing?.kind ?? "event");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const id = editing?.id;
  const run = (work: Promise<void>, done: string, failed: string) => {
    setBusy(true);
    work.then(
      () => {
        toast.success(done);
        onClose();
      },
      (e) => {
        setBusy(false);
        refused(e, failed);
      },
    );
  };
  return (
    <>
      <Dialog open={!!editing && !confirm} onOpenChange={(o) => !o && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{id ? "Change school event" : "Add school event"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Name" htmlFor="ev-t">
              <Input id="ev-t" value={title} maxLength={190} onChange={(e) => setTitle(e.target.value)} placeholder="Sports day" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Date" htmlFor="ev-d">
                <Input id="ev-d" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Kind" htmlFor="ev-k">
                <AppSelect id="ev-k" value={kind} onChange={(v) => setKind(v as SchoolEventKind)} options={EVENT_KINDS} />
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">Everyone at the school sees it on their calendar.</p>
          </div>
          <DialogFooter>
            {id && (
              <Button variant="destructive" className="sm:me-auto" disabled={busy} onClick={() => setConfirm(true)}>
                Remove
              </Button>
            )}
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={busy || title.trim().length < 3 || !date}
              onClick={() => {
                const e = { title: title.trim(), date, kind };
                run(id ? cal.change(id, e) : cal.add(e), id ? "School event changed" : "School event added", "The event couldn't be saved.");
              }}
            >
              {id ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={(o) => {
          setConfirm(o);
          if (!o && !busy) onClose();
        }}
        title="Remove this event from the calendar?"
        confirmLabel="Remove"
        destructive
        onConfirm={() => id && run(cal.remove(id), "School event removed", "The event couldn't be removed.")}
      />
    </>
  );
}
