"use client";

import { useState } from "react";
import { format } from "date-fns";
import { CalendarClock, MapPin, Plus, Trash2, Video } from "lucide-react";
import { toast } from "sonner";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { clashingMeeting, MEETING_MINUTES, meetingHoursProblem, meetingPhase, meetingTimeProblem, type MeetingPhase } from "@/lib/chat";
import { useChatBackend } from "@/lib/chat-backend";
import { fmtDay, fmtTime } from "@/lib/helpers";
import { useMeetingPlanner, useMyMeetingHours, type BusyMeeting } from "@/lib/sources/meetings";
import { useStore } from "@/lib/store";
import type { ChatMeeting, ID, MeetingHours, User } from "@/lib/types";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

export const PHASE: Record<MeetingPhase, { label: string; tone: string }> = {
  waiting: { label: "Waiting for an answer", tone: "bg-amber-500/15 text-amber-800 dark:text-amber-300" },
  upcoming: { label: "Confirmed", tone: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" },
  now: { label: "Happening now", tone: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" },
  ended: { label: "Finished", tone: "bg-muted text-muted-foreground" },
  unanswered: { label: "Not answered in time", tone: "bg-muted text-muted-foreground" },
  declined: { label: "Declined", tone: "bg-red-500/12 text-red-700 dark:text-red-300" },
  cancelled: { label: "Cancelled", tone: "bg-red-500/12 text-red-700 dark:text-red-300" },
};

/** A meeting with its state and whatever this person can do about it now. */
export function MeetingCard({ meeting, me, other, onJoin, onMove, title }: { meeting: ChatMeeting; me: User; other: User; onJoin: () => void; onMove: () => void; /** Who it is with, outside the conversation. */ title?: string }) {
  const now = useNow();
  const backend = useChatBackend();
  // The server names the child; the demo looks them up.
  const stored = useStore((s) => s.students.find((x) => x.id === meeting.studentId));
  const student = meeting.studentName ?? (stored ? `${stored.firstName} ${stored.lastName}` : undefined);
  const [ending, setEnding] = useState<"decline" | "cancel" | null>(null);
  const [busy, setBusy] = useState(false);
  const step = async (run: () => void | Promise<boolean>) => {
    setBusy(true);
    const done = await run();
    setBusy(false);
    return done !== false;
  };
  const phase = meetingPhase(meeting, now);
  const myTurn = phase === "waiting" && meeting.awaitingId === me.id;
  return (
    <div className="w-full max-w-md rounded-2xl border bg-card p-3.5">
      <div className="flex gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
          <CalendarClock className="size-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-semibold break-words" data-no-translate>
            {meeting.title}
          </p>
          {title && (
            <p className="text-xs text-muted-foreground" data-no-translate>
              {title}
            </p>
          )}
          <p className="text-sm">
            {fmtDay(meeting.startsAt)}, {fmtTime(meeting.startsAt)} · {meeting.minutes} min
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              {meeting.place === "online" ? <Video className="size-3.5" /> : <MapPin className="size-3.5" />}
              {meeting.place === "online" ? "Online" : "At the school"}
            </span>
            {student && (
              <span>
                About <span data-no-translate>{student}</span>
              </span>
            )}
          </p>
          {meeting.note && (
            <p className="text-xs break-words text-muted-foreground" data-no-translate>
              {meeting.note}
            </p>
          )}
          <span className={cn("inline-block rounded-full px-2 py-0.5 text-[11px] font-medium", PHASE[phase].tone)}>{myTurn ? "Waiting for your answer" : PHASE[phase].label}</span>
          {meeting.reason && (phase === "declined" || phase === "cancelled") && (
            <p className="text-xs text-muted-foreground">
              Reason: <span data-no-translate>{meeting.reason}</span>
            </p>
          )}
        </div>
      </div>
      {(phase === "waiting" || phase === "upcoming" || phase === "now") && (
        <div className="mt-3 flex flex-wrap gap-2">
          {myTurn && (
            <Button size="sm" disabled={busy} onClick={() => void step(() => backend.answerMeeting(meeting, me, other.id, true))}>
              Accept
            </Button>
          )}
          {backend.calls && phase === "now" && meeting.place === "online" && (
            <Button size="sm" onClick={onJoin}>
              <Video /> Join
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={onMove}>
            Suggest another time
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEnding(myTurn ? "decline" : "cancel")}>
            {myTurn ? "Decline" : "Cancel meeting"}
          </Button>
        </div>
      )}
      {ending && (
        <ReasonDialog
          decline={ending === "decline"}
          name={other.name}
          onClose={() => setEnding(null)}
          onDone={async (reason) => {
            const done = await step(() => (ending === "decline" ? backend.answerMeeting(meeting, me, other.id, false, reason) : backend.cancelMeeting(meeting, me, other.id, reason)));
            if (done) setEnding(null);
          }}
        />
      )}
    </div>
  );
}

function ReasonDialog({ decline, name, onClose, onDone }: { decline: boolean; name: string; onClose: () => void; onDone: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{decline ? "Decline this meeting?" : "Cancel this meeting?"}</DialogTitle>
          <DialogDescription>{name} will be told.</DialogDescription>
        </DialogHeader>
        <Field label="Reason (optional)" htmlFor="meeting-reason">
          <Textarea id="meeting-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} rows={2} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Keep it
          </Button>
          <Button
            variant="destructive"
            disabled={sending}
            onClick={async () => {
              setSending(true);
              await onDone(reason);
              setSending(false);
            }}
          >
            {decline ? "Decline" : "Cancel meeting"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Proposes a meeting, or another time for one. Where the other person has set
 * their meeting hours, only the free times are offered, with the option to ask for
 * another.
 */
export function MeetingDialog({ conversationId, schoolId, me, other, meeting, onClose }: { conversationId: ID; schoolId: ID | null; me: User; other: User; meeting?: ChatMeeting; onClose: () => void }) {
  const now = useNow();
  const backend = useChatBackend();
  // A parent or student picks from the teacher's hours; a member of staff suggests any time.
  const { ready, hours, days, busyMine, busyTheirs, children } = useMeetingPlanner(conversationId, schoolId, me, other, meeting?.id);

  const [title, setTitle] = useState(meeting?.title ?? "");
  const [note, setNote] = useState("");
  const [picked, setStudentId] = useState("");
  const studentId = picked || children[0]?.id || "";
  const [sending, setSending] = useState(false);
  const [place, setPlace] = useState<ChatMeeting["place"]>(meeting?.place ?? "online");
  const [free, setFree] = useState(false);
  const [slot, setSlot] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [minutes, setMinutes] = useState(meeting?.minutes ?? 30);
  const [tried, setTried] = useState(false);

  const fromHours = !!hours && days.length > 0 && !free;
  const startsAt = fromHours ? slot : date && time ? new Date(`${date}T${time}`).toISOString() : "";
  const length = fromHours ? hours.minutes : minutes;
  const clash = (list: BusyMeeting[]) => !!startsAt && !!clashingMeeting(list, startsAt, length, meeting?.id);
  const timeProblem = (fromHours && !slot ? "Pick one of the free times" : meetingTimeProblem(startsAt, now)) ?? (clash(busyMine) ? "You already have a meeting at that time" : clash(busyTheirs) ? `${other.name} isn't free at that time` : null);
  const titleProblem = title.trim().length >= 3 ? null : "Say what the meeting is about";

  const submit = async () => {
    setTried(true);
    if (timeProblem || titleProblem) return;
    setSending(true);
    const done = await (meeting ? backend.suggestMeetingTime(meeting, me, other.id, startsAt, length) : backend.requestMeeting(conversationId, me, other, { title, note, studentId: studentId || undefined, startsAt, minutes: length, place }));
    setSending(false);
    if (done === false) return;
    toast.success(meeting ? "New time sent" : "Meeting request sent", { description: `${other.name} will be asked to accept it.` });
    onClose();
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{meeting ? "Suggest another time" : "Schedule a meeting"}</DialogTitle>
          <DialogDescription>
            With {other.name}. {hours ? "Pick one of their free times." : "They accept the time, or suggest another."}
          </DialogDescription>
        </DialogHeader>
        {!ready && <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>}
        <div className={cn("space-y-4", !ready && "hidden")}>
          {!meeting && (
            <Field label="What is it about?" required htmlFor="meeting-title" error={tried ? (titleProblem ?? undefined) : undefined}>
              <Input id="meeting-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
            </Field>
          )}
          {!meeting && children.length > 0 && (
            <Field label="Child">
              <AppSelect aria-label="Child" value={studentId} onChange={setStudentId} options={children.map((c) => ({ value: c.id, label: c.name }))} />
            </Field>
          )}
          <Field label="When" required error={tried ? (timeProblem ?? undefined) : undefined}>
            {fromHours ? (
              <div className="max-h-56 space-y-3 overflow-y-auto rounded-lg border p-3">
                {days.map((d) => (
                  <div key={d.day}>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">{fmtDay(d.day)}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {d.slots.map((s) => (
                        <Button key={s} type="button" size="sm" variant={slot === s ? "default" : "outline"} aria-pressed={slot === s} onClick={() => setSlot(s)}>
                          {fmtTime(s)}
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Input type="date" aria-label="Date" value={date} min={format(now, "yyyy-MM-dd")} onChange={(e) => setDate(e.target.value)} />
                <Input type="time" aria-label="Time" value={time} onChange={(e) => setTime(e.target.value)} />
              </div>
            )}
          </Field>
          {hours && days.length > 0 && (
            <Button type="button" variant="link" size="sm" className="-mt-2 h-auto px-0" onClick={() => setFree(!free)}>
              {free ? "Back to the free times" : "None of these suit me"}
            </Button>
          )}
          {hours && days.length === 0 && <p className="-mt-2 text-xs text-muted-foreground">No free times in the next two weeks. Suggest a time and {other.name} will answer.</p>}
          <div className={cn("grid gap-4", !fromHours && !meeting && "sm:grid-cols-2")}>
            {!fromHours && (
              <Field label="Length">
                <AppSelect aria-label="Length" value={String(minutes)} onChange={(v) => setMinutes(Number(v))} options={MEETING_MINUTES.map((m) => ({ value: String(m), label: `${m} minutes` }))} />
              </Field>
            )}
            {!meeting && (
              <Field label="Where">
                <AppSelect
                  aria-label="Where"
                  value={place}
                  onChange={(v) => setPlace(v as ChatMeeting["place"])}
                  options={[
                    { value: "online", label: "Online, in Katon Chat" },
                    { value: "school", label: "At the school" },
                  ]}
                />
              </Field>
            )}
          </div>
          {!meeting && (
            <Field label="Note (optional)" htmlFor="meeting-note">
              <Textarea id="meeting-note" value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)} />
            </Field>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!ready || sending} onClick={() => void submit()}>
            {meeting ? "Send new time" : "Send request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** A member of staff's weekly times for meetings with parents and students. */
export function MeetingHoursDialog({ me, schoolId, onClose }: { me: User; schoolId: ID; onClose: () => void }) {
  const { ready, saved } = useMyMeetingHours(me, schoolId);
  if (!ready)
    return (
      <Dialog open onOpenChange={onClose}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Meeting hours</DialogTitle>
          </DialogHeader>
          <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
        </DialogContent>
      </Dialog>
    );
  return <HoursForm me={me} schoolId={schoolId} saved={saved} onClose={onClose} />;
}

function HoursForm({ me, schoolId, saved, onClose }: { me: User; schoolId: ID; saved?: Pick<MeetingHours, "windows" | "minutes">; onClose: () => void }) {
  const backend = useChatBackend();
  const [sending, setSending] = useState(false);
  const [windows, setWindows] = useState<MeetingHours["windows"]>(saved?.windows ?? [{ day: 2, from: "14:00", to: "16:00" }]);
  const [minutes, setMinutes] = useState(saved?.minutes ?? 20);
  const problem = meetingHoursProblem(windows);
  const change = (i: number, patch: Partial<MeetingHours["windows"][number]>) => setWindows((w) => w.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Meeting hours</DialogTitle>
          <DialogDescription>When parents and students can meet you each week. They pick a free time, and you still accept each request.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {windows.map((w, i) => (
            <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-lg border p-2 sm:grid-cols-[1fr_auto_auto_auto]">
              <AppSelect aria-label="Day" value={String(w.day)} onChange={(v) => change(i, { day: Number(v) })} options={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ value: String(d), label: DAYS[d]! }))} />
              <Button variant="ghost" size="icon-sm" className="sm:order-last" onClick={() => setWindows((x) => x.filter((_, j) => j !== i))} aria-label="Remove this time">
                <Trash2 />
              </Button>
              <Input type="time" aria-label="From" value={w.from} onChange={(e) => change(i, { from: e.target.value })} />
              <Input type="time" aria-label="To" value={w.to} onChange={(e) => change(i, { to: e.target.value })} />
            </div>
          ))}
          {windows.length === 0 && <p className="text-sm text-muted-foreground">With no hours set, parents and students suggest any time.</p>}
          <Button variant="outline" size="sm" onClick={() => setWindows((w) => [...w, { day: ((w.at(-1)?.day ?? 1) + 1) % 7, from: "14:00", to: "16:00" }])}>
            <Plus /> Add a time
          </Button>
          {problem && <p className="text-sm text-destructive">{problem}</p>}
          <Field label="Length of each meeting">
            <AppSelect aria-label="Length of each meeting" value={String(minutes)} onChange={(v) => setMinutes(Number(v))} options={MEETING_MINUTES.map((m) => ({ value: String(m), label: `${m} minutes` }))} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!!problem || sending}
            onClick={async () => {
              setSending(true);
              const done = await backend.saveMeetingHours(schoolId, me.id, windows, minutes);
              setSending(false);
              if (done === false) return;
              toast.success("Meeting hours saved");
              onClose();
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
