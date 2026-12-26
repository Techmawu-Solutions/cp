"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlarmClock, CheckCircle2, Package, PenLine, PlayCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { StatusBadge } from "@/components/common/status-badge";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageLoading } from "@/components/api/load-state";
import { FileViewerDialog } from "@/components/media/file-viewer-dialog";
import { useSessionEditable } from "@/components/academic/session-banner";
import { GradePill } from "@/components/assessment/gradebook";
import { AnswerReview } from "@/components/assessment/answer-review";
import { FilePicker, QuestionInput } from "@/components/assessment/question-input";
import { DocumentMarker } from "@/components/assessment/document-marker";
import { toDocumentMarks } from "@/lib/api/assessments";
import { ApiError } from "@/lib/api/client";
import { uploadFile } from "@/lib/api/courses";
import { paperQuestions, useApiStudentPaper, useStartPaper, useSubmitPaper, workAssessment, type ApiStudentPaper } from "@/lib/api/student-work";
import { loadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";
import { BADGE_EARNED, badgeFor } from "@/lib/badges";
import { correctText, isAnswered } from "@/lib/questions";
import { fmtAgo, fmtDateTime } from "@/lib/helpers";
import type { Assessment, Question, Submission } from "@/lib/types";
import { cn } from "@/lib/utils";
import { RichText } from "@/components/common/rich-text";

/**
 * Taking an assignment or quiz on the server (spec sections 36 and 37). The
 * copy has no answers in it and comes in the student's own order; the server
 * keeps a timed quiz's clock, marks the work when it arrives and shows the
 * correct answers once the work is graded and the assessment is over.
 */
export function ApiTakeAssessment({ id }: { id: string }) {
  const { schoolId, sessionId } = useScope();
  const paper = useApiStudentPaper(schoolId, sessionId, id);
  const state = loadState(!!sessionId, paper);
  if (state.error instanceof ApiError && (state.error.status === 404 || state.error.status === 403)) return <EmptyState title="Not available" description="This assessment isn't assigned to you." className="mt-8" />;
  if (state.pending || state.error || !paper.data) return <PageLoading state={state} />;
  const p = paper.data;
  const a = workAssessment(schoolId!, sessionId!, p, paperQuestions(p));
  if (p.scorm_content_id) return <ScormGradeItem p={p} />;
  return <Take key={a.id} p={p} a={a} />;
}

/** A grade item recorded from a SCORM package: taken in the package, not here (spec section 26.2). */
function ScormGradeItem({ p }: { p: ApiStudentPaper }) {
  return (
    <div className="mx-auto mt-6 max-w-2xl">
      <Card>
        <CardContent className="space-y-3 py-6 text-center">
          <Package className="mx-auto size-10 text-emerald-600" />
          <h1 className="text-xl font-semibold">{p.title}</h1>
          <p className="text-sm text-muted-foreground">This is an interactive SCORM lesson. Open it in your course — your score is recorded here automatically, and your best score counts.</p>
          {p.submission?.score != null && (
            <p className="text-2xl font-semibold tabular-nums">
              {p.submission.score}/{p.total_marks}
            </p>
          )}
          <LinkButton href={`/learn/${p.course_id}/${p.scorm_content_id}`}>
            <PlayCircle /> {p.submission ? "Open again" : "Open lesson"}
          </LinkButton>
        </CardContent>
      </Card>
    </div>
  );
}

function Take({ p, a }: { p: ApiStudentPaper; a: Assessment }) {
  const { schoolId, sessionId } = useScope();
  const router = useRouter();
  const start = useStartPaper(schoolId, sessionId, a.id);
  const send = useSubmitPaper(schoolId, sessionId, a.id);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [viewing, setViewing] = useState(false);
  const [marksOpen, setMarksOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const submitted = useRef(false);
  const sessionOpen = useSessionEditable();
  const sub = p.submission;
  const fileUrl = sub?.file?.url ?? null;
  const fileName = sub?.file?.name ?? "";
  const loadFile = useCallback(async () => {
    if (!fileUrl) throw new Error("not ready");
    return { url: fileUrl, name: fileName };
  }, [fileUrl, fileName]);
  // The teacher's marks on the document, read only, once the work is graded.
  const marked = useMemo<Submission | null>(
    () => (sub && sub.document_marks.length ? { id: sub.id, assessmentId: p.id, studentId: "", submittedAt: sub.submitted_at, answers: {}, fileName, score: sub.score, status: sub.status, marks: toDocumentMarks(sub.document_marks) } : null),
    [sub, p.id, fileName],
  );
  const canSubmit = sessionOpen && (p.state === "todo" || p.state === "overdue") && p.status === "published" && !p.time_up;
  const hasQuestions = a.questions.length > 0;
  const deadline = p.ends_at ? Date.parse(p.ends_at) : null;
  const optionOrder = new Map(p.questions.map((q) => [q.id, q.option_order]));
  const optionOrderOf = (q: Question) => optionOrder.get(q.id) ?? (q.options ?? []).map((_, i) => i);
  const needsFile = a.questions.some((q) => q.type === "file") || (!hasQuestions && a.type !== "quiz");

  useEffect(() => {
    if (!deadline || sub) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [deadline, sub]);
  const remaining = deadline ? Math.max(0, deadline - now) : 0;

  const submit = async (auto = false) => {
    if (submitted.current) return;
    submitted.current = true;
    setBusy(true);
    try {
      const fileId = file ? await uploadFile(schoolId!, sessionId, file, setProgress, "submission") : null;
      const given = Object.fromEntries(Object.entries(answers).filter(([, v]) => v.trim() !== ""));
      const done = await send({ answers: given, text: text.trim() || null, file_id: fileId });
      const score = done.submission?.score;
      toast.success(auto ? "Time's up — your answers were submitted" : "Submitted", { description: score != null ? `You scored ${score}/${a.totalMarks}.` : "Your teacher will grade it soon." });
      const badge = badgeFor(a, score);
      if (badge) toast.success(BADGE_EARNED[badge]);
    } catch (e) {
      submitted.current = false;
      toast.error(e instanceof ApiError ? e.message : "Your work couldn't be handed in. Try again.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };
  // Hands in whatever the student has answered when the clock reaches zero.
  const onTimeUp = useEffectEvent(() => void submit(true));
  useEffect(() => {
    if (deadline && remaining === 0 && canSubmit && !sub) onTimeUp();
  }, [deadline, remaining, canSubmit, sub]);

  const begin = async () => {
    setBusy(true);
    try {
      await start();
      setNow(Date.now());
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "The quiz couldn't be started. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const answered = a.questions.filter((q) => (q.type === "file" ? !!file : isAnswered(q, answers[q.id]))).length;
  const back = a.type === "quiz" ? "/student/quizzes" : "/student/assignments";
  const header = (
    <PageHeader
      breadcrumbs={[{ label: a.type === "quiz" ? "Quizzes" : "Assignments", href: back }, { label: a.title }]}
      title={a.title}
      description={
        <span className="flex flex-wrap items-center gap-2">
          {p.subject_name} · {a.totalMarks} marks{a.durationMinutes ? ` · ${a.durationMinutes} min` : ""} · Due {fmtDateTime(a.dueDate)} ({fmtAgo(a.dueDate)})
        </span>
      }
    />
  );

  // ---- after submission: result view
  if (sub) {
    const pct = sub.score != null ? (sub.score / a.totalMarks) * 100 : null;
    return (
      <>
        {header}
        <div className="mx-auto max-w-3xl space-y-4">
          <Card>
            <CardContent className="flex flex-wrap items-center gap-4">
              {pct != null ? <CheckCircle2 className="size-8 text-emerald-600" /> : <Send className="size-8 text-primary" />}
              <div className="flex-1">
                <p className="font-semibold">{pct != null ? "Graded" : "Submitted — waiting for your teacher to grade"}</p>
                <p className="text-sm text-muted-foreground">
                  Submitted {fmtDateTime(sub.submitted_at)}
                  {sub.file ? ` · ${sub.file.name}` : ""}
                </p>
              </div>
              {sub.file && (
                <Button size="xs" variant="outline" disabled={!sub.file.url} onClick={() => setViewing(true)}>
                  View my file
                </Button>
              )}
              {pct != null && (
                <div className="text-right">
                  <p className="text-3xl font-semibold tabular-nums">
                    {sub.score}/{a.totalMarks}
                  </p>
                  <GradePill percent={pct} />
                </div>
              )}
            </CardContent>
            {pct != null && marked && (
              <CardContent className="flex flex-wrap items-center gap-3 border-t pt-3">
                <PenLine className="size-5 text-amber-600" />
                <p className="flex-1 text-sm">Your teacher marked your work on the document.</p>
                <Button size="sm" variant="outline" disabled={!fileUrl} onClick={() => setMarksOpen(true)}>
                  See the marks
                </Button>
                <DocumentMarker submission={marked} editable={false} open={marksOpen} onOpenChange={setMarksOpen} file={loadFile} />
              </CardContent>
            )}
            {sub.feedback && (
              <CardContent className="border-t pt-3">
                <p className="text-xs text-muted-foreground">Teacher feedback</p>
                <p className="text-sm">{sub.feedback}</p>
              </CardContent>
            )}
            {sub.text && (
              <CardContent className="border-t pt-3">
                <p className="text-xs text-muted-foreground">Your answer</p>
                <p className="text-sm whitespace-pre-wrap">{sub.text}</p>
              </CardContent>
            )}
          </Card>
          {a.questions.map((q, i) => (
            <AnswerReview key={q.id} q={q} index={i} given={sub.answers[q.id] ?? undefined} earned={sub.marks[q.id] ?? null} correct={p.answers_shown ? correctText(q) : null} />
          ))}
          <Button variant="outline" onClick={() => router.push(back)}>
            Back
          </Button>
        </div>
        {sub.file && <FileViewerDialog open={viewing} onOpenChange={setViewing} url={sub.file.url} fileName={sub.file.name} />}
      </>
    );
  }

  if (!canSubmit)
    return (
      <>
        {header}
        {!sessionOpen ? (
          <EmptyState title="This session is closed" description="Work from a closed academic session can't be submitted any more." />
        ) : p.time_up ? (
          <EmptyState title="Time ran out" description="The time for this quiz ended before your answers were handed in. Talk to your teacher if you think this is a mistake." />
        ) : (
          <EmptyState title={p.state === "missed" ? "Submissions are closed" : "This assessment isn't open"} description="Talk to your teacher if you think this is a mistake." />
        )}
      </>
    );

  // ---- quiz start screen
  if (p.timed && !p.started_at)
    return (
      <>
        {header}
        <Card className="mx-auto max-w-lg text-center">
          <CardHeader>
            <CardTitle>Ready to start?</CardTitle>
            {a.description && <RichText text={a.description} className="text-sm text-muted-foreground" />}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div className="rounded-lg bg-muted p-3">
                <p className="text-xl font-semibold">{a.questions.length}</p>questions
              </div>
              <div className="rounded-lg bg-muted p-3">
                <p className="text-xl font-semibold">{a.durationMinutes}</p>minutes
              </div>
              <div className="rounded-lg bg-muted p-3">
                <p className="text-xl font-semibold">{a.totalMarks}</p>marks
              </div>
            </div>
            <p className="text-xs text-muted-foreground">The timer starts when you begin and keeps running if you leave the page. Your answers are submitted automatically when time runs out.</p>
            <Button size="lg" className="w-full" disabled={busy} onClick={() => void begin()}>
              <AlarmClock /> Start quiz
            </Button>
          </CardContent>
        </Card>
      </>
    );

  // ---- answering
  const mm = Math.floor(remaining / 60_000);
  const ss = Math.floor((remaining % 60_000) / 1000);
  return (
    <>
      {header}
      <div className="mx-auto max-w-3xl space-y-4">
        {deadline && (
          <div className={cn("sticky top-16 z-20 flex items-center gap-3 rounded-xl border bg-card/95 px-4 py-2 shadow-sm backdrop-blur", remaining < 60_000 && "border-red-500/50")}>
            <AlarmClock className={cn("size-4", remaining < 60_000 && "text-red-600")} />
            <span className={cn("font-mono text-lg font-semibold tabular-nums", remaining < 60_000 && "text-red-600")}>
              {String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
            </span>
            <Progress value={(answered / Math.max(1, a.questions.length)) * 100} className="flex-1" />
            <span className="text-xs text-muted-foreground">
              {answered}/{a.questions.length} answered
            </span>
          </div>
        )}
        {a.description && (
          <Card>
            <CardContent className="text-sm">
                  <RichText text={a.description} />
                </CardContent>
          </Card>
        )}
        {a.questions.map((q, i) => (
          <QuestionInput key={q.id} q={q} index={i} value={answers[q.id] ?? ""} onChange={(v) => setAnswers((x) => ({ ...x, [q.id]: v }))} onFile={setFile} file={file} optionOrder={optionOrderOf(q)} />
        ))}
        {!hasQuestions && (
          <Card>
            <CardHeader>
              <CardTitle>Your submission</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your answer here (optional if you upload a file)" />
              <FilePicker file={file} onFile={setFile} />
            </CardContent>
          </Card>
        )}
        {progress != null && <Progress value={progress * 100} />}
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{p.state === "overdue" && <StatusBadge status="late">Late submission</StatusBadge>}</p>
          <Button
            size="lg"
            disabled={busy}
            onClick={() => {
              if (!hasQuestions && !text.trim() && !file) return toast.error("Write an answer or upload a file");
              if (needsFile && hasQuestions && !file) return toast.error("Upload the required file");
              setConfirm(true);
            }}
          >
            <Send /> Submit
          </Button>
        </div>
      </div>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Submit your work?" description={hasQuestions && answered < a.questions.length ? `You've answered ${answered} of ${a.questions.length} questions. You can't change your answers after submitting.` : "You can't change your answers after submitting."} confirmLabel="Submit" onConfirm={() => void submit()} />
    </>
  );
}
