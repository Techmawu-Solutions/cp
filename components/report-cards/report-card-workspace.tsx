"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { FileText, Printer, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageLoading } from "@/components/api/load-state";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { NamedStudent } from "@/components/common/student-name";
import { DataTable } from "@/components/tables/data-table";
import { fmtScore } from "@/components/report-cards/report-card-document";
import { missingLabel, useReportCardCourse, useReportCardOverview, useReportCardSheet, type ReportCardCourse, type ReportCardEntries, type ReportCardSheetRow } from "@/lib/api/report-cards";
import { loadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";
import { errorText } from "@/lib/errors";

type SheetRow = ReportCardSheetRow & { id: string };

const failed = (e: unknown) => toast.error(errorText(e, "That couldn't be saved"));

/**
 * Preparing report cards (spec section 38.3): the classes and courses on
 * one page, then a class's sheet (?class=) or a course's comments (?course=).
 * `base` is the page's own address, for links back to the list.
 */
export function ReportCardWorkspace({ base }: { base: string }) {
  const params = useSearchParams();
  const classId = params.get("class");
  const courseId = params.get("course");
  if (classId) return <ClassSheet key={classId} classId={classId} base={base} />;
  if (courseId) return <CourseComments key={courseId} courseId={courseId} base={base} />;
  return <Overview base={base} />;
}

function Overview({ base }: { base: string }) {
  const { schoolId, sessionId } = useScope();
  const overview = useReportCardOverview(schoolId, sessionId);
  const state = loadState(!!sessionId, overview);
  if (state.pending || state.error || !overview.data) return <PageLoading state={state} />;
  const { classes, courses } = overview.data;

  return (
    <div className="space-y-6">
      {(overview.data.can_manage || classes.length > 0) && (
        <DataTable
          rows={classes}
          search={(c) => `${c.name} ${c.level} ${c.class_teacher ?? ""}`}
          searchPlaceholder="Search classes"
          emptyTitle="No classes this session"
          emptyDescription={overview.data.can_manage ? "Classes set up for the session appear here." : "Classes you are the class teacher of appear here."}
          columns={[
            { key: "name", header: "Class", sort: (c) => c.name, cell: (c) => <span className="font-medium" data-no-translate>{c.name}</span> },
            { key: "level", header: "Year group", sort: (c) => c.level, cell: (c) => <span data-no-translate>{c.level}</span> },
            { key: "teacher", header: "Class teacher", cell: (c) => (c.class_teacher ? <span data-no-translate>{c.class_teacher}</span> : <span className="text-muted-foreground">None yet</span>) },
            { key: "published", header: "Published", sort: (c) => c.published, cell: (c) => <span className="tabular-nums">{`${c.published} of ${c.students}`}</span> },
            {
              key: "open",
              header: "",
              cell: (c) => (
                <LinkButton href={`${base}?class=${c.id}`} size="sm" variant="outline">
                  Open
                </LinkButton>
              ),
            },
          ]}
        />
      )}
      {courses.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Your subjects</CardTitle>
            <CardDescription>Write a short comment for each student. It prints beside the subject on their report card.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            {courses.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="font-medium" data-no-translate>
                    {c.title}
                  </p>
                  <p className="text-xs text-muted-foreground" data-no-translate>
                    {c.subject} · {c.class}
                  </p>
                </div>
                <LinkButton href={`${base}?course=${c.id}`} size="sm" variant="outline">
                  Comments
                </LinkButton>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      {!overview.data.can_manage && classes.length === 0 && courses.length === 0 && <EmptyState title="Nothing to prepare this session" description="Report cards are prepared for the classes you are the class teacher of, and commented on for the subjects you teach." />}
    </div>
  );
}

function ClassSheet({ classId, base }: { classId: string; base: string }) {
  const { schoolId, sessionId } = useScope();
  const sheet = useReportCardSheet(schoolId, sessionId, classId);
  const state = loadState(!!sessionId, sheet.query);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<ReportCardSheetRow | null>(null);
  const [publishing, setPublishing] = useState<"all" | "ticked" | null>(null);
  const data = sheet.query.data;

  const rows = useMemo<SheetRow[]>(() => (data?.students ?? []).map((s) => ({ ...s, id: s.student.id })), [data]);
  const drafts = rows.filter((s) => s.card.status !== "published");
  if (state.pending || state.error || !data) return <PageLoading state={state} />;
  const canPublish = data.can_manage && data.writable;
  // Vacation Classes: live classes in place of school days, a coordinator in place of the head (spec section 38.3).
  const vacation = data.session.type === "vacation";
  const published = rows.length - drafts.length;
  // Ticking picks students to publish (those still being prepared) or to print (those published).
  const tickedDrafts = drafts.filter((r) => ticked.has(r.id)).map((r) => r.id);
  const tickedPublished = rows.filter((r) => r.card.status === "published" && ticked.has(r.id)).map((r) => r.id);
  const toPublish = publishing === "ticked" ? drafts.filter((r) => ticked.has(r.id)) : drafts;
  const unfinished = toPublish.filter((r) => r.missing.length > 0).length;

  const publish = (ids: string[] | null) =>
    sheet
      .publish(ids)
      .then((n) => {
        toast.success(n === 1 ? "1 report card published" : `${n} report cards published`);
        setTicked(new Set());
      })
      .catch(failed);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <LinkButton href={base} variant="ghost" size="sm">
          All classes
        </LinkButton>
        <span className="text-lg font-semibold" data-no-translate>
          {data.class.name}
        </span>
        <span className="text-sm text-muted-foreground" data-no-translate>
          {data.session.name}
        </span>
        {!data.writable && <Badge variant="outline">Session closed</Badge>}
      </div>
      <p className="text-sm text-muted-foreground">
        {`Class work counts for ${data.settings.class_share}% and the exam for ${100 - data.settings.class_share}%.`} {data.settings.show_positions ? "Positions are shown." : "Positions are not shown."}
      </p>

      <div className="flex flex-wrap items-end gap-2">
        {!vacation && <NextTermField semester={data.session.type === "semester"} key={data.next_term_begins ?? ""} saved={data.next_term_begins ?? ""} writable={data.writable} onSave={(d) => sheet.saveNextTerm(d)} />}
        <div className="ms-auto flex flex-wrap gap-2">
          {tickedPublished.length > 0 && (
            <LinkButton href={`/report-cards/print?class=${classId}&students=${tickedPublished.join(",")}`} variant="outline">
              <Printer className="size-4" />
              {`Print ${tickedPublished.length} ticked`}
            </LinkButton>
          )}
          {published > 0 && (
            <LinkButton href={`/report-cards/print?class=${classId}`} variant="outline">
              <Printer className="size-4" />
              Print published cards
            </LinkButton>
          )}
          {canPublish && tickedDrafts.length > 0 && (
            <Button variant="outline" onClick={() => setPublishing("ticked")}>
              <Send className="size-4" />
              {`Publish ${tickedDrafts.length} ticked`}
            </Button>
          )}
          {canPublish && drafts.length > 0 && (
            <Button onClick={() => setPublishing("all")}>
              <Send className="size-4" />
              Publish all
            </Button>
          )}
        </div>
      </div>

      <DataTable
        rows={rows}
        search={(r) => `${r.student.name} ${r.student.student_number}`}
        searchPlaceholder="Search students"
        emptyTitle="No students in this class"
        emptyDescription="Students placed in the class this session appear here."
        initialSort={{ key: "student", dir: "asc" }}
        columns={[
          ...(canPublish || published > 0
            ? [
                {
                  key: "tick",
                  header: "",
                  cell: (r: SheetRow) =>
                    r.card.status !== "published" && !canPublish ? null : (
                      <Checkbox
                        aria-label={r.card.status === "published" ? "Tick to print" : "Tick to publish"}
                        checked={ticked.has(r.student.id)}
                        onCheckedChange={(on: boolean) =>
                          setTicked((t) => {
                            const next = new Set(t);
                            if (on) next.add(r.student.id);
                            else next.delete(r.student.id);
                            return next;
                          })
                        }
                      />
                    ),
                },
              ]
            : []),
          { key: "student", header: "Student", sort: (r) => r.student.name, cell: (r) => <NamedStudent name={r.student.name} username={r.student.student_number} /> },
          { key: "average", header: "Average", sort: (r) => r.average ?? -1, cell: (r) => <span className="tabular-nums">{r.average == null ? "No marks" : `${fmtScore(r.average)}%`}</span> },
          ...(data.settings.show_positions ? [{ key: "position", header: "Position", sort: (r: SheetRow) => r.position ?? 9999, cell: (r: SheetRow) => <span className="tabular-nums">{r.position ?? "—"}</span> }] : []),
          {
            key: "status",
            header: "Status",
            sort: (r) => r.card.status,
            cell: (r) => (r.card.status === "published" ? <Badge variant="secondary">Published</Badge> : <Badge variant="outline">Being prepared</Badge>),
          },
          {
            key: "missing",
            header: "Still to fill in",
            cell: (r) => (r.missing.length === 0 ? <span className="text-muted-foreground">—</span> : <span className="text-xs">{r.missing.map((m) => missingLabel(m, vacation)).join(", ")}</span>),
          },
          {
            key: "actions",
            header: "",
            cell: (r) => (
              <div className="flex justify-end gap-1">
                {r.card.status !== "published" && data.writable && (
                  <Button size="sm" variant="outline" onClick={() => setEditing(r)}>
                    Entries
                  </Button>
                )}
                {r.card.id && (
                  <LinkButton href={`/report-cards/${r.card.id}`} size="sm" variant="ghost" aria-label="Open the report card">
                    <FileText className="size-4" />
                  </LinkButton>
                )}
              </div>
            ),
          },
        ]}
      />

      {editing && (
        <EntriesDialog
          row={editing}
          canManage={data.can_manage}
          vacation={vacation}
          onClose={() => setEditing(null)}
          onSave={(body) =>
            sheet
              .saveEntries(editing.student.id, body)
              .then(() => {
                toast.success("Saved");
                setEditing(null);
              })
              .catch(failed)
          }
        />
      )}
      <ConfirmDialog
        open={publishing !== null}
        onOpenChange={(o) => !o && setPublishing(null)}
        title={publishing === "ticked" ? "Publish the ticked report cards?" : "Publish every report card still being prepared?"}
        description={
          <>
            {unfinished > 0 && <span className="mb-2 block font-medium text-foreground">{unfinished === 1 ? "1 of these cards still has something to fill in (see Still to fill in)." : `${unfinished} of these cards still have something to fill in (see Still to fill in).`}</span>}
            Publishing freezes the marks and positions on each card, gives it a code to check it by, and tells the student. To change one afterwards, withdraw it and publish it again.
          </>
        }
        confirmLabel="Publish"
        onConfirm={() => {
          const which = publishing;
          setPublishing(null);
          void publish(which === "ticked" ? tickedDrafts : null);
        }}
      />
    </div>
  );
}

function NextTermField({ semester, saved, writable, onSave }: { semester: boolean; saved: string; writable: boolean; onSave: (date: string | null) => Promise<unknown> }) {
  const [date, setDate] = useState(saved);
  return (
    <>
      <div className="space-y-1">
        <Label htmlFor="next-term">{semester ? "Next semester begins" : "Next term begins"}</Label>
        <Input id="next-term" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={!writable} className="w-44" />
      </div>
      <Button
        variant="outline"
        disabled={!writable || date === saved}
        onClick={() =>
          onSave(date || null)
            .then(() => toast.success("Saved on the cards still being prepared"))
            .catch(failed)
        }
      >
        Save date
      </Button>
    </>
  );
}

function EntriesDialog({ row, canManage, vacation, onClose, onSave }: { row: ReportCardSheetRow; canManage: boolean; vacation: boolean; onClose: () => void; onSave: (body: ReportCardEntries) => Promise<unknown> }) {
  const c = row.card;
  const [form, setForm] = useState({
    conduct: c.conduct ?? "",
    attitude: c.attitude ?? "",
    interest: c.interest ?? "",
    class_teacher_remark: c.class_teacher_remark ?? "",
    head_remark: c.head_remark ?? "",
    days_present: c.days_present == null ? "" : String(c.days_present),
    days_open: c.days_open == null ? "" : String(c.days_open),
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  const save = async () => {
    setBusy(true);
    await onSave({
      conduct: form.conduct,
      attitude: form.attitude,
      interest: form.interest,
      class_teacher_remark: form.class_teacher_remark,
      days_present: num(form.days_present),
      days_open: num(form.days_open),
      ...(canManage ? { head_remark: form.head_remark } : {}),
    });
    setBusy(false);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle data-no-translate>{row.student.name}</DialogTitle>
          <DialogDescription>The class teacher&apos;s entries for this report card{canManage ? (vacation ? ", and the coordinator's remark" : ", and the head's remark") : ""}.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {(["conduct", "attitude", "interest"] as const).map((k) => (
              <div key={k} className="space-y-1">
                <Label htmlFor={`entry-${k}`}>{k === "conduct" ? "Conduct" : k === "attitude" ? "Attitude" : "Interest"}</Label>
                <Input id={`entry-${k}`} value={form[k]} onChange={set(k)} maxLength={60} />
              </div>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="entry-present">{vacation ? "Live classes attended" : "Days present"}</Label>
              <Input id="entry-present" type="number" min={0} max={400} value={form.days_present} onChange={set("days_present")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="entry-open">{vacation ? "Live classes held" : "Days the school was open"}</Label>
              <Input id="entry-open" type="number" min={0} max={400} value={form.days_open} onChange={set("days_open")} />
            </div>
          </div>
          {vacation && <p className="text-xs text-muted-foreground">Leave these blank to use the live classes the student attended.</p>}
          <div className="space-y-1">
            <Label htmlFor="entry-remark">Class teacher&apos;s remark</Label>
            <Textarea id="entry-remark" value={form.class_teacher_remark} onChange={set("class_teacher_remark")} maxLength={500} rows={3} />
          </div>
          {canManage && (
            <div className="space-y-1">
              <Label htmlFor="entry-head">{vacation ? "Coordinator's remark" : "Head's remark"}</Label>
              <Textarea id="entry-head" value={form.head_remark} onChange={set("head_remark")} maxLength={500} rows={3} />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={busy}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CourseComments({ courseId, base }: { courseId: string; base: string }) {
  const { schoolId, sessionId } = useScope();
  const course = useReportCardCourse(schoolId, sessionId, courseId);
  const state = loadState(!!sessionId, course.query);
  const data = course.query.data;
  if (state.pending || state.error || !data) return <PageLoading state={state} />;
  return <CommentsForm key={course.query.dataUpdatedAt} data={data} base={base} onSave={course.save} />;
}

function CommentsForm({ data, base, onSave }: { data: ReportCardCourse; base: string; onSave: (comments: { student_id: string; comment: string | null }[]) => Promise<number> }) {
  const [comments, setComments] = useState<Record<string, string>>(() => Object.fromEntries(data.students.map((s) => [s.student.id, s.comment ?? ""])));
  const [busy, setBusy] = useState(false);
  const changed = data.students.filter((s) => !s.published && (comments[s.student.id] ?? "") !== (s.comment ?? ""));

  const save = () => {
    setBusy(true);
    onSave(changed.map((s) => ({ student_id: s.student.id, comment: (comments[s.student.id] ?? "").trim() || null })))
      .then((n) => toast.success(n === 1 ? "1 comment saved" : `${n} comments saved`))
      .catch(failed)
      .finally(() => setBusy(false));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <LinkButton href={base} variant="ghost" size="sm">
          All classes and subjects
        </LinkButton>
        <span className="text-lg font-semibold" data-no-translate>
          {data.course.title}
        </span>
        <span className="text-sm text-muted-foreground" data-no-translate>
          {data.course.subject} · {data.course.class}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">A short comment for each student, up to 300 characters. Cards already published keep the comment they had.</p>
      {data.students.length === 0 ? (
        <EmptyState title="No students registered" description="Students registered for this subject appear here." />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {data.students.map((s) => (
              <div key={s.student.id} className="grid gap-2 p-3 sm:grid-cols-[14rem_6rem_1fr]">
                <NamedStudent name={s.student.name} username={s.student.student_number} />
                <div className="text-sm tabular-nums">
                  {s.total == null ? <span className="text-muted-foreground">No marks</span> : fmtScore(s.total)}
                  {s.grade && (
                    <span className="ms-1 font-semibold" data-no-translate>
                      {s.grade}
                    </span>
                  )}
                </div>
                <Textarea
                  aria-label="Comment"
                  value={comments[s.student.id] ?? ""}
                  onChange={(e) => setComments((c) => ({ ...c, [s.student.id]: e.target.value }))}
                  maxLength={300}
                  rows={2}
                  disabled={!data.writable || s.published}
                  placeholder={s.published ? "Published" : "Comment"}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      <div className="flex justify-end">
        <Button onClick={save} disabled={busy || changed.length === 0 || !data.writable}>
          Save comments
        </Button>
      </div>
    </div>
  );
}

/** In the in-browser demo: report cards are worked out and signed on the server only. */
export function ReportCardsOffline() {
  return <EmptyState title="Report cards are on the live platform" description="Report cards are worked out from real marks and signed by the school, so they are prepared on the platform's server, not in this demo." />;
}
