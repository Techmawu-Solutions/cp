"use client";

import { useCallback, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, PenLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NamedStudent } from "@/components/common/student-name";
import { FileViewerDialog } from "@/components/media/file-viewer-dialog";
import { DocumentMarker } from "@/components/assessment/document-marker";
import { MarkCount } from "@/components/assessment/mark-count";
import { QuestionPreview } from "@/components/assessment/question-preview";
import { ApiError } from "@/lib/api/client";
import { gradeOnServer, markSaver, toSubmission, useApiSubmission, useRefreshAssessments, type ApiSubmission } from "@/lib/api/assessments";
import { schoolKey } from "@/lib/api/workspace";
import { useScope } from "@/lib/session";
import { fmtDateTime } from "@/lib/helpers";
import type { Assessment, DocumentMark } from "@/lib/types";

/**
 * Grades one student's work on the server (spec section 37.2): their answers,
 * the file and text they handed in, marks on the document, and the score and
 * feedback. Read only in a closed session, or without `assessments.grade`.
 */
export function ApiGradeDialog({ assessment, submissionId, readOnly, onClose }: { assessment: Assessment; submissionId: string | null; readOnly: boolean; onClose: () => void }) {
  const { schoolId, sessionId } = useScope();
  const one = useApiSubmission(schoolId, sessionId, submissionId);
  const close = () => onClose();
  return (
    <Dialog open={!!submissionId} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-2xl">
        {one.data && one.data.id === submissionId ? (
          <Grading key={one.data.id} a={assessment} s={one.data} readOnly={readOnly} onClose={close} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{one.error ? "This work couldn't be opened." : "Opening the work…"}</DialogTitle>
              <DialogDescription>{assessment.title}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={close}>
                Close
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Grading({ a, s, readOnly, onClose }: { a: Assessment; s: ApiSubmission; readOnly: boolean; onClose: () => void }) {
  const { schoolId, sessionId } = useScope();
  const qc = useQueryClient();
  const refresh = useRefreshAssessments();
  const [score, setScore] = useState(s.score != null ? String(s.score) : "");
  const [feedback, setFeedback] = useState(s.feedback ?? "");
  const [marks, setMarks] = useState<DocumentMark[]>(() => toSubmission(s).marks ?? []);
  const [marking, setMarking] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const work = useMemo(() => ({ ...toSubmission(s), marks }), [s, marks]);
  const saver = useMemo(() => markSaver(schoolId!, sessionId, s.id, (e) => toast.error(e instanceof ApiError ? e.message : "Your marks couldn't be saved. Try again.")), [schoolId, sessionId, s.id]);
  const fileUrl = s.file?.url ?? null;
  const fileName = s.file?.name ?? "";
  const load = useCallback(async () => {
    if (!fileUrl) throw new Error("not ready");
    return { url: fileUrl, name: fileName };
  }, [fileUrl, fileName]);
  const n = Number(score);
  const valid = score.trim() !== "" && !Number.isNaN(n) && n >= 0 && n <= a.totalMarks;
  const answered = Object.keys(s.answers).length > 0;

  const finish = async () => {
    await saver.flush();
    await qc.invalidateQueries({ queryKey: schoolKey(schoolId, "assessments") });
    onClose();
  };
  const save = async () => {
    setBusy(true);
    try {
      await saver.flush();
      await gradeOnServer(schoolId!, sessionId, s.id, n, feedback.trim());
      await refresh(schoolId);
      toast.success("Grade saved");
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "The grade couldn't be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          <NamedStudent name={s.student.name} username={s.student.username} usernameClassName="text-xs" />
        </DialogTitle>
        <DialogDescription>
          {a.title} · submitted {fmtDateTime(s.submitted_at)}
        </DialogDescription>
      </DialogHeader>
      <div className="max-h-[50vh] space-y-3 overflow-y-auto pr-1">
        {s.file && (
          <div className="space-y-2 rounded-lg border p-3 text-sm">
            <div className="flex items-center gap-2">
              <FileText className="size-4 shrink-0 text-primary" /> <span className="min-w-0 truncate">{s.file.name}</span>
              <Button size="xs" variant="outline" className="ml-auto" disabled={!fileUrl} onClick={() => setViewing(true)}>
                Open
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t pt-2">
              <Button size="sm" variant={readOnly ? "outline" : "default"} disabled={!fileUrl} onClick={() => setMarking(true)}>
                <PenLine /> {readOnly ? "See the marks on the document" : "Mark on the document"}
              </Button>
              <MarkCount marks={marks} />
            </div>
            {!fileUrl && <p className="text-xs text-muted-foreground">The file is still being checked. Try again in a moment.</p>}
            <DocumentMarker
              submission={work}
              editable={!readOnly}
              open={marking}
              onOpenChange={setMarking}
              file={load}
              onSave={(next) => {
                setMarks(next);
                saver.save(next);
              }}
            />
            <FileViewerDialog open={viewing} onOpenChange={setViewing} url={fileUrl} fileName={s.file.name} />
          </div>
        )}
        {s.text && <p className="rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">{s.text}</p>}
        {a.questions.map((q, i) => (
          <QuestionPreview key={q.id} q={q} index={i} answer={answered ? (s.answers[q.id] ?? "") : undefined} />
        ))}
        {!s.file && !s.text && !answered && <p className="text-sm text-muted-foreground">This grade was entered directly in the gradebook.</p>}
      </div>
      {readOnly ? (
        <div className="grid grid-cols-1 gap-3 border-t pt-3 text-sm sm:grid-cols-[140px_1fr]">
          <div>
            <p className="font-medium">Score / {a.totalMarks}</p>
            <p className="tabular-nums">{s.score ?? "—"}</p>
          </div>
          <div>
            <p className="font-medium">Feedback</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{s.feedback || "—"}</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-[140px_1fr]">
          <div>
            <label className="text-sm font-medium" htmlFor="g-score">
              Score / {a.totalMarks}
            </label>
            <Input id="g-score" inputMode="decimal" value={score} onChange={(e) => setScore(e.target.value)} aria-invalid={score !== "" && !valid} />
          </div>
          <div>
            <label className="text-sm font-medium" htmlFor="g-fb">
              Feedback
            </label>
            <Textarea id="g-fb" className="min-h-32" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
          </div>
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => void finish()}>
          {readOnly ? "Close" : "Cancel"}
        </Button>
        {!readOnly && (
          <Button disabled={!valid || busy} onClick={() => void save()}>
            Save grade
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
