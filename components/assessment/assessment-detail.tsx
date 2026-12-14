"use client";

import { StudentName } from "@/components/common/student-name";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, Lock, Package, Pencil, PenLine, Send, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { EmptyState } from "@/components/common/empty-state";
import { StatusBadge } from "@/components/common/status-badge";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { DataTable } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { DocumentMarker } from "@/components/assessment/document-marker";
import { SubmissionFileButton } from "@/components/assessment/submission-file";
import { writtenComments } from "@/lib/document-marks";
import { AccessDenied } from "@/components/layout/app-shell";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { ASSESSMENT_TYPES } from "@/components/assessment/assessments-table";
import { answerText, correctText, markQuestion, parseList, questionLabel } from "@/lib/questions";
import { MathText } from "@/components/common/math-text";
import { ZoomableImage } from "@/components/common/zoomable-image";
import { useSchoolData } from "@/lib/queries";
import { PORTAL_HOME, studentName, useCurrentUser, useMyTeacher } from "@/lib/session";
import { useStore } from "@/lib/store";
import { gradeSubmission, publishAssessment } from "@/lib/actions";
import { avg, fmtDateTime } from "@/lib/helpers";
import type { Question, Submission } from "@/lib/types";
import { cn } from "@/lib/utils";

export function AssessmentDetail({ id, base }: { id: string; base: "/teacher" | "/school" }) {
  const d = useSchoolData();
  const me = useCurrentUser();
  const myTeacher = useMyTeacher();
  const router = useRouter();
  const [grading, setGrading] = useState<Submission | null>(null);
  const [closing, setClosing] = useState(false);
  const editable = useSessionEditable();
  const a = d.byId.assessment.get(id);
  const subs = useMemo(() => d.submissions.filter((s) => s.assessmentId === id), [d.submissions, id]);

  if (!a) return <EmptyState title="Assessment not found in this session" className="mt-8" />;
  if (me?.portal === "teacher" && a.teacherId !== myTeacher?.id) return <AccessDenied home={PORTAL_HOME.teacher} message="You can only open assessments for courses you teach." />;
  // Role permissions decide every action, for teachers too (spec section 10); a closed session is read-only (spec section 6.5).
  const mayGrade = !!me?.can("assessments.grade");
  const canGrade = editable && mayGrade;
  const canUpdate = editable && !!me?.can("assessments.update");
  const canExport = !!me?.can("assessments.export");
  const course = d.byId.course.get(a.courseId);
  const roster = d.placements.filter((p) => p.classId === a.classId).map((p) => d.byId.student.get(p.studentId)!).filter(Boolean);
  const submittedIds = new Set(subs.map((s) => s.studentId));
  const missing = roster.filter((s) => !submittedIds.has(s.id));
  const graded = subs.filter((s) => s.score != null);
  const avgPct = avg(graded.map((s) => (s.score! / a.totalMarks) * 100));

  return (
    <>
      <SessionBanner />
      <PageHeader
        breadcrumbs={[{ label: course?.title ?? "Course", href: `${base}/courses/${a.courseId}?tab=assessments` }, { label: a.title }]}
        title={a.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {ASSESSMENT_TYPES.find((t) => t.value === a.type)?.label} · {a.totalMarks} marks{a.durationMinutes ? ` · ${a.durationMinutes} min` : ""}{a.shuffleQuestions ? " · Questions shuffled" : ""}{a.shuffleOptions ? " · Options shuffled" : ""} · Due {fmtDateTime(a.dueDate)} <StatusBadge status={a.status} />
          </span>
        }
        actions={
          (canUpdate || canExport) && (
            <>
              {canUpdate && a.status === "draft" && (
                <>
                  <Button variant="outline" onClick={() => router.push(`/teacher/assessments/new?edit=${a.id}`)}>
                    <Pencil /> Edit
                  </Button>
                  <Button
                    onClick={() => {
                      useStore.getState().update("assessments", a.id, { status: "published" });
                      publishAssessment({ ...a, status: "published" });
                      toast.success("Published — students notified");
                    }}
                  >
                    <Send /> Publish
                  </Button>
                </>
              )}
              {canUpdate && a.status === "published" && (
                <Button variant="outline" onClick={() => setClosing(true)}>
                  <Lock /> Close submissions
                </Button>
              )}
              {canExport && <ExportButton
                filename={`results-${a.title.replace(/\W+/g, "-")}`}
                header={["Student ID", "Student", "Submitted", "Score", "Out of", "Status", "Feedback"]}
                rows={() => roster.map((s) => { const sub = subs.find((x) => x.studentId === s.id); return [s.studentNumber, studentName(s), sub?.submittedAt ?? "", sub?.score ?? "", a.totalMarks, sub?.status ?? "not submitted", sub?.feedback ?? ""]; })}
              />}
            </>
          )
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Submitted", value: `${subs.length}/${roster.length}` },
          { label: "Graded", value: `${graded.length}` },
          { label: "Awaiting grading", value: `${subs.length - graded.length}` },
          { label: "Average", value: graded.length ? `${avgPct.toFixed(1)}%` : "—" },
        ].map((s) => (
          <Card key={s.label} size="sm" className="px-4">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="text-2xl font-semibold tabular-nums">{s.value}</p>
          </Card>
        ))}
      </div>
      {a.scormContentId && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3 text-sm">
          <Package className="size-5 text-emerald-600" />
          <span className="flex-1">Scores come from a SCORM package: each student&apos;s best score is recorded here automatically. You can still change a grade.</span>
          <LinkButton size="sm" variant="outline" href={`${base}/courses/${a.courseId}/items/${a.scormContentId}`}>
            Open package & results
          </LinkButton>
        </div>
      )}
      <Tabs defaultValue="submissions">
        <TabsList variant="line" className="mb-3">
          <TabsTrigger value="submissions">Submissions ({subs.length})</TabsTrigger>
          <TabsTrigger value="missing">Not submitted ({missing.length})</TabsTrigger>
          <TabsTrigger value="questions">Questions ({a.questions.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="submissions">
          <DataTable
            rows={subs}
            search={(s) => studentName(d.byId.student.get(s.studentId))}
            initialSort={{ key: "status", dir: "desc" }}
            onRowClick={mayGrade ? setGrading : undefined}
            emptyTitle="No submissions yet"
            columns={[
              { key: "student", header: "Student", sort: (s) => studentName(d.byId.student.get(s.studentId)), cell: (s) => <StudentName student={d.byId.student.get(s.studentId)} /> },
              { key: "at", header: "Submitted", sort: (s) => s.submittedAt, cell: (s) => (<span className={cn("whitespace-nowrap", Date.parse(s.submittedAt) > Date.parse(a.dueDate) && "text-amber-600")}>{fmtDateTime(s.submittedAt)}</span>) },
              { key: "file", header: "Attachment", cell: (s) => (s.fileName ? <span className="flex items-center gap-1 text-xs"><FileText className="size-3.5" /> {s.fileName}</span> : "—") },
              { key: "score", header: "Score", sort: (s) => s.score ?? -1, cell: (s) => (s.score != null ? <span className="font-semibold tabular-nums">{s.score}/{a.totalMarks}</span> : "—") },
              { key: "status", header: "Status", sort: (s) => (s.status === "graded" ? 0 : 1), cell: (s) => <StatusBadge status={s.status === "late" ? "late" : s.status} /> },
              { key: "act", header: "", className: "text-right", cell: (s) => mayGrade && <Button size="sm" variant={s.status === "graded" || !canGrade ? "ghost" : "outline"}>{!canGrade ? "View" : s.status === "graded" ? "Review" : "Grade"}</Button> },
            ]}
          />
        </TabsContent>
        <TabsContent value="missing">
          <Card>
            <CardContent className="divide-y">
              {missing.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Everyone has submitted.</p>}
              {missing.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2 text-sm">
                  <StudentName student={s} nameClassName="font-normal" />
                  <span className="text-xs text-muted-foreground">{s.studentNumber}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="questions">
          <div className="space-y-3">
            {a.description && (
              <Card>
                <CardContent className="text-sm whitespace-pre-wrap">{a.description}</CardContent>
              </Card>
            )}
            {a.questions.map((q, i) => (
              <QuestionPreview key={q.id} q={q} index={i} />
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <GradeDialog readOnly={!canGrade} submission={grading} onClose={() => setGrading(null)} />
      <ConfirmDialog
        open={closing}
        onOpenChange={setClosing}
        title="Close submissions?"
        description="Students who haven't submitted will no longer be able to. Missing work counts as zero in the gradebook."
        confirmLabel="Close"
        onConfirm={() => (useStore.getState().update("assessments", a.id, { status: "closed" }), toast.success("Submissions closed"))}
      />
    </>
  );
}

function QuestionPreview({ q, index, answer }: { q: Question; index: number; answer?: string }) {
  const earned = answer !== undefined ? markQuestion(q, answer) : null;
  const correct = correctText(q);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-start gap-2 text-sm">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px]">{index + 1}</span>
          <MathText className="flex-1 font-normal" text={q.prompt} />
          {earned != null && (
            <span className={cn("flex shrink-0 items-center gap-1 text-xs tabular-nums", earned >= q.marks ? "text-emerald-700 dark:text-emerald-400" : earned > 0 ? "text-amber-700 dark:text-amber-400" : "text-red-700 dark:text-red-400")}>
              {earned >= q.marks ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />} {earned}/{q.marks}
            </span>
          )}
        </CardTitle>
        <CardDescription>
          {questionLabel(q.type)} · {q.marks} marks
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        {q.image && <ZoomableImage src={q.image} alt={q.imageAlt} className="mb-2 block w-fit max-w-sm" />}
        {(q.type === "mcq" || q.type === "multi_select") &&
          q.options?.map((o, i) => {
            const isRight = q.type === "mcq" ? String(i) === q.answer : (q.answers ?? []).includes(String(i));
            const chosen = answer !== undefined && (q.type === "mcq" ? answer === String(i) : parseList<number>(answer).includes(i));
            return (
              <p key={i} className={cn("rounded px-2 py-0.5", isRight && "bg-emerald-500/10 font-medium", chosen && !isRight && "bg-red-500/10")}>
                {q.optionImages?.[i] && <ZoomableImage src={q.optionImages[i]!} className="mr-2 inline-block max-w-20 align-middle [&_img]:max-h-12" />}
                {String.fromCharCode(65 + i)}. <MathText text={o || (q.optionImages?.[i] ? "" : "—")} />
                {chosen && <span className="ml-2 text-xs text-muted-foreground">(chosen)</span>}
              </p>
            );
          })}
        {q.type !== "mcq" && q.type !== "multi_select" && correct && (
          <p className="text-muted-foreground">
            Correct answer: <MathText className="font-medium text-foreground" text={correct} />
          </p>
        )}
        {answer !== undefined && q.type !== "mcq" && q.type !== "multi_select" && (
          <p className="mt-2 rounded-lg bg-muted p-2 whitespace-pre-wrap">
            <span className="text-xs text-muted-foreground">Student answer: </span>
            {answerText(q, answer) ? <MathText text={answerText(q, answer)} /> : <em>No answer</em>}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** Grades a submission; read-only shows the answers and grade without editing (a closed session, spec section 6.5). */
function GradeDialog({ submission, onClose, readOnly = false }: { submission: Submission | null; onClose: () => void; readOnly?: boolean }) {
  const d = useSchoolData();
  const [score, setScore] = useState("");
  const [feedback, setFeedback] = useState("");
  const [marking, setMarking] = useState(false);
  const [loaded, setLoaded] = useState<string | null>(null);
  if (submission && submission.id !== loaded) {
    setLoaded(submission.id);
    setScore(submission.score != null ? String(submission.score) : "");
    setFeedback(submission.feedback ?? "");
  }
  // The marks change while the dialog is open, so they are read from the store, not the row that was clicked.
  const live = useStore((s) => (submission ? s.submissions.find((x) => x.id === submission.id) : undefined)) ?? submission ?? undefined;
  const a = submission ? d.byId.assessment.get(submission.assessmentId) : undefined;
  const student = submission ? d.byId.student.get(submission.studentId) : undefined;
  const n = Number(score);
  const valid = score !== "" && !Number.isNaN(n) && n >= 0 && n <= (a?.totalMarks ?? 0);
  return (
    <Dialog open={!!submission} onOpenChange={(o) => !o && (onClose(), setLoaded(null))}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            <StudentName student={student} usernameClassName="text-xs" />
          </DialogTitle>
          <DialogDescription>
            {a?.title} · submitted {submission && fmtDateTime(submission.submittedAt)}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[50vh] space-y-3 overflow-y-auto pr-1">
          {submission?.fileName && (
            <div className="space-y-2 rounded-lg border p-3 text-sm">
              <div className="flex items-center gap-2">
                <FileText className="size-4 shrink-0 text-primary" /> <span className="min-w-0 truncate">{submission.fileName}</span>
                <SubmissionFileButton submission={submission} />
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t pt-2">
                <Button size="sm" variant={readOnly ? "outline" : "default"} onClick={() => setMarking(true)}>
                  <PenLine /> {readOnly ? "See the marks on the document" : "Mark on the document"}
                </Button>
                <MarkCount marks={live?.marks} />
              </div>
              {live && <DocumentMarker submission={live} editable={!readOnly} open={marking} onOpenChange={setMarking} />}
            </div>
          )}
          {submission?.text && <p className="rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">{submission.text}</p>}
          {a?.questions.map((q, i) => <QuestionPreview key={q.id} q={q} index={i} answer={Object.keys(submission?.answers ?? {}).length ? (submission?.answers[q.id] ?? "") : undefined} />)}
          {!submission?.fileName && !submission?.text && Object.keys(submission?.answers ?? {}).length === 0 && <p className="text-sm text-muted-foreground">This grade was entered directly in the gradebook.</p>}
        </div>
        {readOnly ? (
          <div className="grid grid-cols-1 gap-3 border-t pt-3 text-sm sm:grid-cols-[140px_1fr]">
            <div>
              <p className="font-medium">Score / {a?.totalMarks}</p>
              <p className="tabular-nums">{submission?.score ?? "—"}</p>
            </div>
            <div>
              <p className="font-medium">Feedback</p>
              <p className="whitespace-pre-wrap text-muted-foreground">{submission?.feedback || "—"}</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-[140px_1fr]">
            <div>
              <label className="text-sm font-medium" htmlFor="g-score">
                Score / {a?.totalMarks}
              </label>
              <Input id="g-score" inputMode="decimal" value={score} onChange={(e) => setScore(e.target.value)} aria-invalid={score !== "" && !valid} />
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="g-fb">
                Feedback
              </label>
              <Textarea id="g-fb" rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {readOnly ? "Close" : "Cancel"}
          </Button>
          {!readOnly && <Button
            disabled={!valid}
            onClick={() => {
              if (!submission) return;
              gradeSubmission(submission, n, feedback.trim());
              useStore.getState().audit({ schoolId: a?.schoolId ?? null, action: "Grade updated", target: `${a?.title} — ${studentName(student)}`, category: "assessment" });
              toast.success("Grade saved — student notified");
              onClose();
              setLoaded(null);
            }}
          >
            Save grade
          </Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** How much the teacher has marked on the document. */
function MarkCount({ marks }: { marks: Submission["marks"] }) {
  if (!marks?.length) return <span className="text-xs text-muted-foreground">No marks on the document yet.</span>;
  const written = writtenComments(marks);
  return (
    <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
      <span>
        Comments: <span className="font-medium text-foreground tabular-nums">{written}</span>
      </span>
      <span>
        Ticks and crosses: <span className="font-medium text-foreground tabular-nums">{marks.filter((m) => m.kind !== "comment").length}</span>
      </span>
    </span>
  );
}
