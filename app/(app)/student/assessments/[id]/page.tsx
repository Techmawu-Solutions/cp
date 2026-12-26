"use client";

import { DocumentMarker } from "@/components/assessment/document-marker";
import { SubmissionFileButton, storeSubmissionFile, submissionFileKey } from "@/components/assessment/submission-file";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AlarmClock, CheckCircle2, Package, PenLine, PlayCircle, Send } from "lucide-react";
import { LinkButton } from "@/components/common/link-button";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { useSessionEditable } from "@/components/academic/session-banner";
import { StatusBadge } from "@/components/common/status-badge";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { GradePill } from "@/components/assessment/gradebook";
import { AnswerReview } from "@/components/assessment/answer-review";
import { FilePicker, QuestionInput } from "@/components/assessment/question-input";
import { ApiTakeAssessment } from "@/components/assessment/api-take";
import { usesApi } from "@/lib/api/mode";
import { correctText, isAnswered, markQuestion, shuffled } from "@/lib/questions";
import { useStudentData } from "@/lib/student";
import { submitAssessment } from "@/lib/actions";
import { BADGE_EARNED, badgeFor } from "@/lib/badges";
import { fmtAgo, fmtDateTime } from "@/lib/helpers";
import type { Assessment, Question } from "@/lib/types";
import { cn } from "@/lib/utils";
import { RichText } from "@/components/common/rich-text";

/** Assignment / Quiz taking (spec section 64 screens 38–39): on the server, or from the demo store. */
export default function TakeAssessmentPage() {
  const { id } = useParams<{ id: string }>();
  return usesApi("school") ? <ApiTakeAssessment id={id} /> : <DemoTakeAssessment id={id} />;
}

function DemoTakeAssessment({ id }: { id: string }) {
  const s = useStudentData();
  const a = s.assessments.find((x) => x.id === id);
  if (!a) return <EmptyState title="Not available" description="This assessment isn't assigned to you." className="mt-8" />;
  if (a.scormContentId) return <ScormGradeItem a={a} />;
  return <Take key={a.id} a={a} />;
}

/** A grade item recorded from a SCORM package: taken in the package, not here (spec section 26.2). */
function ScormGradeItem({ a }: { a: Assessment }) {
  const s = useStudentData();
  const sub = s.submissionFor(a);
  return (
    <div className="mx-auto mt-6 max-w-2xl">
      <Card>
        <CardContent className="space-y-3 py-6 text-center">
          <Package className="mx-auto size-10 text-emerald-600" />
          <h1 className="text-xl font-semibold">{a.title}</h1>
          <p className="text-sm text-muted-foreground">This is an interactive SCORM lesson. Open it in your course — your score is recorded here automatically, and your best score counts.</p>
          {sub?.score != null && (
            <p className="text-2xl font-semibold tabular-nums">
              {sub.score}/{a.totalMarks}
            </p>
          )}
          <LinkButton href={`/learn/${a.courseId}/${a.scormContentId}`}>
            <PlayCircle /> {sub ? "Open again" : "Open lesson"}
          </LinkButton>
        </CardContent>
      </Card>
    </div>
  );
}

function Take({ a }: { a: Assessment }) {
  const s = useStudentData();
  const router = useRouter();
  const sub = s.submissionFor(a);
  const state = s.stateOf(a);
  const timed = a.type === "quiz" && !!a.durationMinutes;
  const [started, setStarted] = useState(!timed);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [marksOpen, setMarksOpen] = useState(false);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const submitted = useRef(false);
  // Nothing can be submitted into a closed session (spec section 6.5).
  const sessionOpen = useSessionEditable();
  const canSubmit = sessionOpen && (state === "todo" || state === "overdue") && a.status === "published";
  const hasQuestions = a.questions.length > 0;
  // Per-student order: the same student always sees the same order (seeded by student and assessment).
  const seed = `${a.id}:${s.student?.id ?? ""}`;
  const questions = a.shuffleQuestions ? shuffled(a.questions, seed) : a.questions;
  const optionOrderOf = (q: Question) => {
    const idx = (q.options ?? []).map((_, i) => i);
    return a.shuffleOptions && (q.type === "mcq" || q.type === "multi_select") ? shuffled(idx, `${seed}:${q.id}`) : idx;
  };
  const needsFile = a.questions.some((q) => q.type === "file") || (!hasQuestions && a.type !== "quiz");

  const submit = (auto = false) => {
    if (submitted.current || !s.student) return;
    submitted.current = true;
    const result = submitAssessment(a, s.student.id, answers, { fileName: file?.name, text: text.trim() || undefined });
    if (file) storeSubmissionFile(submissionFileKey(result.id), file);
    toast.success(auto ? "Time's up — your answers were submitted" : "Submitted", { description: result.score != null ? `You scored ${result.score}/${a.totalMarks}.` : "Your teacher will grade it soon." });
    const badge = badgeFor(a, result.score);
    if (badge) toast.success(BADGE_EARNED[badge]);
  };

  const start = () => {
    setStarted(true);
    if (timed) {
      const t = Date.now();
      setNow(t);
      setDeadline(t + a.durationMinutes! * 60_000);
    }
  };
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [deadline]);
  const remaining = deadline ? Math.max(0, deadline - now) : 0;
  // Submits whatever the student has answered when the timer reaches zero.
  const onTimeUp = useEffectEvent(() => submit(true));
  useEffect(() => {
    if (deadline && remaining === 0 && canSubmit) onTimeUp();
  }, [deadline, remaining, canSubmit]);

  const answered = a.questions.filter((q) => (q.type === "file" ? !!file : isAnswered(q, answers[q.id]))).length;
  const header = (
    <PageHeader
      breadcrumbs={[{ label: a.type === "quiz" ? "Quizzes" : "Assignments", href: a.type === "quiz" ? "/student/quizzes" : "/student/assignments" }, { label: a.title }]}
      title={a.title}
      description={
        <span className="flex flex-wrap items-center gap-2">
          {s.d.byId.subject.get(a.subjectId)?.name} · {a.totalMarks} marks{a.durationMinutes ? ` · ${a.durationMinutes} min` : ""} · Due {fmtDateTime(a.dueDate)} ({fmtAgo(a.dueDate)})
        </span>
      }
    />
  );

  // ---- after submission: result view
  if (sub) {
    // Correct answers wait until nobody else can still hand the work in.
    const revealed = a.status === "closed" || now > Date.parse(a.dueDate);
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
                <p className="text-sm text-muted-foreground">Submitted {fmtDateTime(sub.submittedAt)}{sub.fileName ? ` · ${sub.fileName}` : ""}</p>
              </div>
              {sub.fileName && <SubmissionFileButton submission={sub} label="View my file" />}
              {pct != null && (
                <div className="text-right">
                  <p className="text-3xl font-semibold tabular-nums">
                    {sub.score}/{a.totalMarks}
                  </p>
                  <GradePill percent={pct} />
                </div>
              )}
            </CardContent>
            {pct != null && !!sub.marks?.length && (
              <CardContent className="flex flex-wrap items-center gap-3 border-t pt-3">
                <PenLine className="size-5 text-amber-600" />
                <p className="flex-1 text-sm">Your teacher marked your work on the document.</p>
                <Button size="sm" variant="outline" onClick={() => setMarksOpen(true)}>
                  See the marks
                </Button>
                <DocumentMarker submission={sub} editable={false} open={marksOpen} onOpenChange={setMarksOpen} />
              </CardContent>
            )}
            {sub.feedback && (
              <CardContent className="border-t pt-3">
                <p className="text-xs text-muted-foreground">Teacher feedback</p>
                <p className="text-sm">{sub.feedback}</p>
              </CardContent>
            )}
          </Card>
          {Object.keys(sub.answers).length > 0 &&
            questions.map((q, i) => {
              const given = sub.answers[q.id];
              const earned = markQuestion(q, given);
              return <AnswerReview key={q.id} q={q} index={i} given={given} earned={earned} correct={revealed && sub.score != null ? correctText(q) : null} />;
            })}
          <Button variant="outline" onClick={() => router.push(a.type === "quiz" ? "/student/quizzes" : "/student/assignments")}>
            Back
          </Button>
        </div>
      </>
    );
  }

  if (!canSubmit)
    return (
      <>
        {header}
        {sessionOpen ? (
          <EmptyState title={state === "missed" ? "Submissions are closed" : "This assessment isn't open"} description="Talk to your teacher if you think this is a mistake." />
        ) : (
          <EmptyState title="This session is closed" description="Work from a closed academic session can't be submitted any more." />
        )}
      </>
    );

  // ---- quiz start screen
  if (!started)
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
            <p className="text-xs text-muted-foreground">The timer starts when you begin and your answers are submitted automatically when time runs out.</p>
            <Button size="lg" className="w-full" onClick={start}>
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
        {timed && (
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
        {questions.map((q, i) => (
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
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{state === "overdue" && <StatusBadge status="late">Late submission</StatusBadge>}</p>
          <Button
            size="lg"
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
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Submit your work?" description={hasQuestions && answered < a.questions.length ? `You've answered ${answered} of ${a.questions.length} questions. You can't change your answers after submitting.` : "You can't change your answers after submitting."} confirmLabel="Submit" onConfirm={() => submit()} />
    </>
  );
}
