"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Lock, Package, Pencil, Send } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { EmptyState } from "@/components/common/empty-state";
import { StatusBadge } from "@/components/common/status-badge";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { NamedStudent } from "@/components/common/student-name";
import { DataTable } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { PageLoading } from "@/components/api/load-state";
import { AccessDenied } from "@/components/layout/app-shell";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { ASSESSMENT_TYPES } from "@/components/assessment/assessments-table";
import { QuestionPreview } from "@/components/assessment/question-preview";
import { ApiGradeDialog } from "@/components/assessment/api-grade-dialog";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { toAssessment, useApiAssessment, useApiAssessmentResults, useRefreshAssessments } from "@/lib/api/assessments";
import { scope } from "@/lib/api/workspace";
import { loadState } from "@/lib/sources/load";
import { PORTAL_HOME, useCurrentUser, useScope } from "@/lib/session";
import { avg, fmtDateTime } from "@/lib/helpers";
import { cn } from "@/lib/utils";
import { RichText } from "@/components/common/rich-text";
import { SaveQuestionsButton } from "@/components/question-bank/save-to-bank";

type Row = { id: string; student: { id: string; name: string; student_number: string; username: string }; submission: { id: string; submitted_at: string; score: number | null; status: "submitted" | "graded" | "late"; file_name: string | null; feedback: string | null } | null };

/**
 * One assessment on the server (spec sections 35 to 38): its details, the
 * work handed in by everyone registered for the course, and its questions
 * with their answers. Publishing and closing happen here; students hand work
 * in, and teachers grade it, as those parts move to the server.
 */
export function ApiAssessmentDetail({ id, base }: { id: string; base: "/teacher" | "/school" }) {
  const { schoolId, sessionId } = useScope();
  const me = useCurrentUser();
  const router = useRouter();
  const editable = useSessionEditable();
  const refresh = useRefreshAssessments();
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [grading, setGrading] = useState<string | null>(null);
  const one = useApiAssessment(schoolId, sessionId, id);
  const results = useApiAssessmentResults(schoolId, sessionId, id);
  const state = loadState(true, one, results);

  if (state.error instanceof ApiError && state.error.status === 404) return <EmptyState title="Assessment not found in this session" className="mt-8" />;
  if (state.error instanceof ApiError && state.error.status === 403) return <AccessDenied home={PORTAL_HOME[me?.portal ?? "teacher"]} message="You can only open assessments for courses you teach." />;
  if (state.pending || state.error || !one.data) return <PageLoading state={state} />;

  const a = toAssessment(schoolId!, one.data);
  const rows: Row[] = (results.data ?? []).map((r) => ({ ...r, id: r.student.id }));
  const subs = rows.filter((r) => r.submission);
  const missing = rows.filter((r) => !r.submission);
  const graded = subs.filter((r) => r.submission!.score != null);
  const avgPct = avg(graded.map((r) => (r.submission!.score! / a.totalMarks) * 100));
  const canUpdate = editable && !!me?.can("assessments.update");
  const canGrade = editable && !!me?.can("assessments.grade");
  const mayGrade = !!me?.can(["assessments.grade", "assessments.view"]);
  const canExport = !!me?.can("assessments.export");

  const change = async (to: "publish" | "close") => {
    setBusy(true);
    try {
      await unwrap(api.POST(to === "publish" ? "/v1/assessments/{assessment}/publish" : "/v1/assessments/{assessment}/close", { params: { path: { assessment: a.id } }, headers: scope(schoolId!, sessionId) }));
      await refresh(schoolId);
      toast.success(to === "publish" ? "Published" : "Submissions closed");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SessionBanner />
      <PageHeader
        breadcrumbs={[{ label: one.data.course_title, href: `${base}/courses/${a.courseId}?tab=assessments` }, { label: a.title }]}
        title={a.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {ASSESSMENT_TYPES.find((t) => t.value === a.type)?.label} · {a.totalMarks} marks{a.durationMinutes ? ` · ${a.durationMinutes} min` : ""}
            {a.shuffleQuestions ? " · Questions shuffled" : ""}
            {a.shuffleOptions ? " · Options shuffled" : ""} · Due {fmtDateTime(a.dueDate)} <StatusBadge status={a.status} />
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
                  <Button disabled={busy} onClick={() => void change("publish")}>
                    <Send /> Publish
                  </Button>
                </>
              )}
              {canUpdate && a.status === "published" && (
                <Button variant="outline" disabled={busy} onClick={() => setClosing(true)}>
                  <Lock /> Close submissions
                </Button>
              )}
              {canExport && (
                <ExportButton
                  filename={`results-${a.title.replace(/\W+/g, "-")}`}
                  header={["Student ID", "Student", "Submitted", "Score", "Out of", "Status", "Feedback"]}
                  rows={() => rows.map((r) => [r.student.student_number, r.student.name, r.submission?.submitted_at ?? "", r.submission?.score ?? "", a.totalMarks, r.submission?.status ?? "not submitted", r.submission?.feedback ?? ""])}
                />
              )}
            </>
          )
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Submitted", value: `${subs.length}/${rows.length}` },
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
            search={(r) => `${r.student.name} ${r.student.username}`}
            initialSort={{ key: "status", dir: "desc" }}
            onRowClick={mayGrade ? (r) => setGrading(r.submission!.id) : undefined}
            emptyTitle="No submissions yet"
            columns={[
              { key: "student", header: "Student", sort: (r) => r.student.name, cell: (r) => <NamedStudent name={r.student.name} username={r.student.username} /> },
              { key: "at", header: "Submitted", sort: (r) => r.submission!.submitted_at, cell: (r) => <span className={cn("whitespace-nowrap", Date.parse(r.submission!.submitted_at) > Date.parse(a.dueDate) && "text-amber-600")}>{fmtDateTime(r.submission!.submitted_at)}</span> },
              { key: "file", header: "Attachment", cell: (r) => (r.submission!.file_name ? <span className="flex items-center gap-1 text-xs"><FileText className="size-3.5" /> {r.submission!.file_name}</span> : "—") },
              { key: "score", header: "Score", sort: (r) => r.submission!.score ?? -1, cell: (r) => (r.submission!.score != null ? <span className="font-semibold tabular-nums">{r.submission!.score}/{a.totalMarks}</span> : "—") },
              { key: "status", header: "Status", sort: (r) => (r.submission!.status === "graded" ? 0 : 1), cell: (r) => <StatusBadge status={r.submission!.status} /> },
              { key: "act", header: "", className: "text-right", cell: (r) => mayGrade && <Button size="sm" variant={r.submission!.status === "graded" || !canGrade ? "ghost" : "outline"}>{!canGrade ? "View" : r.submission!.status === "graded" ? "Review" : "Grade"}</Button> },
            ]}
          />
        </TabsContent>
        <TabsContent value="missing">
          <Card>
            <CardContent className="divide-y">
              {missing.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Everyone has submitted.</p>}
              {missing.map((r) => (
                <div key={r.student.id} className="flex items-center justify-between py-2 text-sm">
                  <NamedStudent name={r.student.name} username={r.student.username} nameClassName="font-normal" />
                  <span className="text-xs text-muted-foreground">{r.student.student_number}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="questions">
          <div className="space-y-3">
            {a.description && (
              <Card>
                <CardContent className="text-sm">
                  <RichText text={a.description} />
                </CardContent>
              </Card>
            )}
            {me?.can("assessments.create") && <SaveQuestionsButton questions={a.questions} subjectId={a.subjectId} />}
            {a.questions.map((q, i) => (
              <QuestionPreview key={q.id} q={q} index={i} />
            ))}
          </div>
        </TabsContent>
      </Tabs>
      <ApiGradeDialog assessment={a} submissionId={grading} readOnly={!canGrade} onClose={() => setGrading(null)} />
      <ConfirmDialog
        open={closing}
        onOpenChange={setClosing}
        title="Close submissions?"
        description="Students who haven't submitted will no longer be able to. Missing work counts as zero in the gradebook."
        confirmLabel="Close"
        onConfirm={() => void change("close")}
      />
    </>
  );
}
