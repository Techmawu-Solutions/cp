"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Megaphone, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Field } from "@/components/forms/field";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { UserAvatar } from "@/components/common/user-avatar";
import { PageLoading } from "@/components/api/load-state";
import { useSessionEditable } from "@/components/academic/session-banner";
import { ApiError } from "@/lib/api/client";
import { useAnnouncements, useCourseAnnouncements, type AnnouncementRow, type NewAnnouncement } from "@/lib/api/announcements";
import { loadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";
import { fmtAgo, fmtDateTime } from "@/lib/helpers";
import { RichText, plainText } from "@/components/common/rich-text";
import { RichTextEditor } from "@/components/common/rich-text-editor";

/**
 * Announcements on the server (spec section 41): the list as everyone reads
 * it, the dialog to post one, and the latest few for dashboards.
 */

/** The server's reason, or the fallback. */
function refused(e: unknown, fallback: string) {
  const why = e instanceof ApiError ? (e.details[0]?.messages?.[0] ?? e.message) : undefined;
  toast.error(why || fallback);
}

/** One announcement as it reads in a list. */
function AnnouncementCard({ a, showCourse, onDelete }: { a: AnnouncementRow; showCourse: boolean; onDelete?: () => void }) {
  return (
    <Card>
      <CardContent className="flex gap-3">
        <UserAvatar name={a.author.name} color={a.author.avatar_color} size="sm" className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <p className="font-medium" data-no-translate>
              {a.title}
            </p>
            {showCourse && (
              <span className="text-xs text-muted-foreground">
                {a.course ? <span data-no-translate>{a.course.title}</span> : "Whole school"}
              </span>
            )}
          </div>
          <div className="mt-1 text-sm text-muted-foreground" data-no-translate>
            <RichText text={a.body} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground" title={fmtDateTime(a.created_at)}>
            <span data-no-translate>{a.author.name}</span> · {fmtAgo(a.created_at)}
          </p>
        </div>
        {onDelete && (
          <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label="Take down" title="Take down">
            <Trash2 />
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

/** A list of announcements, with taking one down for whoever may. */
function AnnouncementStack({ rows, showCourse, remove, editable }: { rows: AnnouncementRow[]; showCourse: boolean; remove: (id: string) => Promise<void>; editable: boolean }) {
  const [doomed, setDoomed] = useState<AnnouncementRow | null>(null);
  return (
    <div className="space-y-3">
      {rows.map((a) => (
        <AnnouncementCard key={a.id} a={a} showCourse={showCourse} onDelete={editable && a.can_delete ? () => setDoomed(a) : undefined} />
      ))}
      <ConfirmDialog
        open={!!doomed}
        onOpenChange={(o) => !o && setDoomed(null)}
        title="Take this announcement down?"
        description="It disappears from everyone's list. Notifications already sent stay in their bells."
        confirmLabel="Take down"
        destructive
        onConfirm={() => {
          const a = doomed;
          if (!a) return;
          remove(a.id).then(
            () => toast.success("Announcement taken down"),
            (e) => refused(e, "The announcement couldn't be taken down."),
          );
        }}
      />
    </div>
  );
}

/** The form inside the dialog: keyed by the dialog so each opening starts empty. */
function AnnounceForm({ to, onSend, onDone }: { to: string; onSend: (a: NewAnnouncement) => Promise<void>; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [email, setEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <div className="space-y-3">
        <Field label="Title" htmlFor="an-t">
          <Input id="an-t" value={title} maxLength={190} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Message" htmlFor="an-b">
          <RichTextEditor id="an-b" value={body} onChange={setBody} minHeight="10rem" />
        </Field>
        <div className="flex items-start gap-2">
          <Checkbox id="an-e" checked={email} onCheckedChange={(v) => setEmail(v === true)} className="mt-0.5" />
          <Label htmlFor="an-e" className="leading-snug font-normal">
            Also send it by email, to those who have an email address and email alerts on
          </Label>
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button
          disabled={busy || title.trim().length < 3 || body.trim() === ""}
          onClick={() => {
            setBusy(true);
            onSend({ title: title.trim(), body: body.trim(), email }).then(
              () => {
                toast.success(`Announcement sent to ${to}`);
                onDone();
              },
              (e) => {
                setBusy(false);
                refused(e, "The announcement couldn't be sent.");
              },
            );
          }}
        >
          Send
        </Button>
      </DialogFooter>
    </>
  );
}

export function AnnounceDialog({ open, onOpenChange, title, description, to, onSend }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description: string; to: string; onSend: (a: NewAnnouncement) => Promise<void> }) {
  const [round, setRound] = useState(0);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setRound((r) => r + 1);
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <AnnounceForm key={round} to={to} onSend={onSend} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** The Announcements page: the school's and the reader's courses', and posting to the whole school. */
export function AnnouncementsPage() {
  const { schoolId, sessionId } = useScope();
  const editable = useSessionEditable();
  const src = useAnnouncements();
  const [open, setOpen] = useState(false);
  const [which, setWhich] = useState<"all" | "school" | "courses">("all");
  const state = loadState(!!schoolId && !!sessionId, src.query);
  if (schoolId && !sessionId) return <EmptyState icon={Megaphone} title="No academic session yet" description="Announcements belong to an academic session. They start once the school has one." />;
  if (state.pending || state.error) return <PageLoading state={state} />;
  const rows = src.rows.filter((a) => (which === "school" ? !a.course : which === "courses" ? !!a.course : true));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "school", "courses"] as const).map((w) => (
          <Button key={w} size="sm" variant={which === w ? "secondary" : "ghost"} onClick={() => setWhich(w)}>
            {w === "all" ? "All" : w === "school" ? "Whole school" : "My courses"}
          </Button>
        ))}
        {src.canPostSchool && editable && (
          <Button size="sm" className="ms-auto" onClick={() => setOpen(true)}>
            <Plus /> New announcement
          </Button>
        )}
      </div>
      {rows.length === 0 ? <EmptyState icon={Megaphone} title="No announcements" description="Announcements from the school and your teachers appear here." /> : <AnnouncementStack rows={rows} showCourse remove={src.remove} editable={editable} />}
      <AnnounceDialog open={open} onOpenChange={setOpen} title="Announcement to the whole school" description="Everyone at the school is told: staff, students and parents." to="the whole school" onSend={src.post} />
    </div>
  );
}

/** One course's announcements: its students read them, its teacher posts them. */
export function CourseAnnouncements({ courseId, courseTitle }: { courseId: string; courseTitle: string }) {
  const editable = useSessionEditable();
  const src = useCourseAnnouncements(courseId);
  const [open, setOpen] = useState(false);
  const state = loadState(true, src.query);
  if (state.pending || state.error) return <PageLoading state={state} />;
  return (
    <div className="space-y-3">
      {src.canPost && editable && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setOpen(true)}>
            <Megaphone /> New announcement
          </Button>
        </div>
      )}
      {src.rows.length === 0 ? <EmptyState icon={Megaphone} title="No announcements" /> : <AnnouncementStack rows={src.rows} showCourse={false} remove={src.remove} editable={editable} />}
      <AnnounceDialog open={open} onOpenChange={setOpen} title={`Announcement to ${courseTitle}`} description="The students registered for this class and subject are told." to="the class" onSend={src.post} />
    </div>
  );
}

/** The latest few announcements, for a dashboard. */
export function LatestAnnouncements({ limit = 3 }: { limit?: number }) {
  const { rows } = useAnnouncements();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Megaphone className="size-4" /> Announcements
        </CardTitle>
        <CardAction>
          <Link href="/announcements" className="text-xs text-primary hover:underline">
            All announcements
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No announcements.</p>}
        {rows.slice(0, limit).map((a) => (
          <div key={a.id}>
            <p className="text-sm font-medium" data-no-translate>
              {a.title}
            </p>
            <p className="line-clamp-2 text-xs text-muted-foreground" data-no-translate>
              {plainText(a.body)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {a.course ? <span data-no-translate>{a.course.title}</span> : "Whole school"} · {fmtAgo(a.created_at)}
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
