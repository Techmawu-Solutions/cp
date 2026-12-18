"use client";

import { useMemo } from "react";
import { toast } from "sonner";
import { NamedStudent } from "@/components/common/student-name";
import { PageLoading } from "@/components/api/load-state";
import { GradebookTable, PerformanceBars, type GradebookRow } from "@/components/assessment/gradebook";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { scope } from "@/lib/api/workspace";
import { gradeAssessment, gradeLine, gradeSubmission, useApiGradebook, useSetScore, windowOf } from "@/lib/api/gradebook";
import { loadState } from "@/lib/sources/load";
import { studentPerformance } from "@/lib/queries";
import { useScope } from "@/lib/session";

/** A course's gradebook on the server (spec sections 38 and 39): scores typed in go straight to it. */
export function ApiGradebook({ courseId, title, editable }: { courseId: string; title: string; editable: boolean }) {
  const { schoolId, sessionId } = useScope();
  const book = useApiGradebook(schoolId, sessionId, courseId);
  const setScore = useSetScore(schoolId, sessionId, courseId);
  const state = loadState(!!sessionId, book);

  const built = useMemo(() => {
    if (!book.data || !schoolId || !sessionId) return null;
    const assessments = book.data.assessments.map((a) => gradeAssessment(schoolId, sessionId, courseId, a));
    const submissions = book.data.scores.map(gradeSubmission);
    const scores = new Map(submissions.map((s) => [`${s.assessmentId}:${s.studentId}`, s]));
    const rows: GradebookRow[] = book.data.students.map((st) => {
      const window = windowOf(st);
      return {
        id: st.id,
        cell: <NamedStudent name={st.name} username={st.username} />,
        name: st.name,
        studentNumber: st.student_number,
        transferred: st.status === "transferred",
        window,
        ...(st.moved_to ? { movedTo: st.moved_to } : {}),
        ...gradeLine(assessments, scores, st.id, window),
      };
    });
    return { assessments, submissions, rows };
  }, [book.data, schoolId, sessionId, courseId]);

  if (state.pending || state.error || !built) return <PageLoading state={state} />;
  return (
    <GradebookTable
      title={title}
      assessments={built.assessments}
      rows={built.rows}
      editable={editable}
      onScore={(a, studentId, v) =>
        void setScore(a.id, studentId, v).catch((e: unknown) => toast.error(e instanceof ApiError ? e.message : "The score couldn't be saved. Try again."))
      }
      onExported={(format) => void unwrap(api.POST("/v1/courses/{course}/gradebook/exports", { params: { path: { course: courseId } }, headers: scope(schoolId!, sessionId), body: { format } })).catch(() => undefined)}
      performance={(studentId) => <PerformanceBars perf={studentPerformance(studentId, built.assessments, built.submissions, built.rows.find((r) => r.id === studentId)?.window)} />}
    />
  );
}
