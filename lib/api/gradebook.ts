"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { countsInWindow, studentPerformance, type ClassWindow } from "@/lib/queries";
import type { Assessment, ID, Submission } from "@/lib/types";

/**
 * Gradebooks and grades on the server (spec sections 38 and 39). The server
 * sends the assessments, the students with when they were in the class, and
 * the scores; the sums are cp's, as in the demo (lib/queries.ts gradebook).
 */

type Book = paths["/v1/courses/{course}/gradebook"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type ApiGrades = paths["/v1/learn/grades"]["get"]["responses"][200]["content"]["application/json"]["data"];
type ApiItem = Book["assessments"][number];
type ApiScore = Book["scores"][number];

/** The assessment fields the gradebook's sums and headings read. */
export const gradeAssessment = (schoolId: ID, sessionId: ID, courseId: ID, a: ApiItem): Assessment => ({
  id: a.id,
  schoolId,
  sessionId,
  courseId,
  subjectId: "",
  classId: "",
  teacherId: "",
  title: a.title,
  description: "",
  type: a.type,
  totalMarks: a.total_marks,
  dueDate: a.due_at,
  status: a.status,
  questions: [],
  createdAt: a.due_at,
});

export const gradeSubmission = (s: ApiScore): Submission => ({ id: s.submission_id, assessmentId: s.assessment_id, studentId: s.student_id, submittedAt: "", answers: {}, score: s.score, status: s.status });

export const windowOf = (r: { from: string | null; until: string | null }): ClassWindow | undefined => (r.from || r.until ? { ...(r.from ? { from: r.from } : {}), ...(r.until ? { until: r.until } : {}) } : undefined);

/** One student's line: what counts for them, what they earned and out of how much (cp lib/queries.ts gradebook). */
export function gradeLine(assessments: Assessment[], scores: Map<string, Submission>, studentId: ID, window: ClassWindow | undefined) {
  const counts = assessments.map((a) => countsInWindow(a.dueDate, window));
  const cells = assessments.map((a, i) => (counts[i] ? (scores.get(`${a.id}:${studentId}`) ?? null) : null));
  const earned = cells.reduce((acc, c) => acc + (c?.score ?? 0), 0);
  const possible = assessments.reduce((acc, a, i) => acc + (counts[i] && (cells[i]?.score != null || a.status === "closed") ? a.totalMarks : 0), 0);
  return { counts, cells, earned, possible, percent: possible ? (earned / possible) * 100 : null };
}

const bookKey = (schoolId: ID | null, sessionId: ID | null, courseId: ID) => [...schoolKey(schoolId, "assessments", sessionId), "gradebook", courseId];

export function useApiGradebook(schoolId: ID | null, sessionId: ID | null, courseId: ID) {
  return useQuery({
    queryKey: bookKey(schoolId, sessionId, courseId),
    queryFn: async () => (await unwrap(api.GET("/v1/courses/{course}/gradebook", { params: { path: { course: courseId } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
}

/** Types a score into the gradebook, or clears it (null), then reads the gradebook again. */
export function useSetScore(schoolId: ID | null, sessionId: ID | null, courseId: ID) {
  const qc = useQueryClient();
  return async (assessmentId: ID, studentId: ID, score: number | null) => {
    await unwrap(api.PUT("/v1/assessments/{assessment}/scores/{student}", { params: { path: { assessment: assessmentId, student: studentId } }, headers: scope(schoolId!, sessionId), body: { score } }));
    await qc.invalidateQueries({ queryKey: schoolKey(schoolId, "assessments") });
    await qc.invalidateQueries({ queryKey: bookKey(schoolId, sessionId, courseId) });
  };
}

/**
 * The signed-in student's work and average in each subject, from GET
 * learn/grades: the Grades page and the dashboard show the same sums.
 */
export function myMarks(grades: ApiGrades, schoolId: ID, sessionId: ID) {
  const me = "me";
  return grades.map((r) => {
    const window = windowOf(r);
    const assessments = r.assessments.map((a) => gradeAssessment(schoolId, sessionId, r.course.id, a));
    // Every score here is the signed-in student's own.
    const submissions = r.scores.map((x) => ({ ...gradeSubmission(x), studentId: me }));
    const items = assessments
      .filter((a) => countsInWindow(a.dueDate, window))
      .map((a) => ({ a, sub: submissions.find((x) => x.assessmentId === a.id) }))
      .sort((x, y) => x.a.dueDate.localeCompare(y.a.dueDate));
    return { r, window, items, perf: studentPerformance(me, assessments, submissions, window) };
  });
}

/** The signed-in student's grades this session. */
export function useApiGrades(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: [...schoolKey(schoolId, "student-work", sessionId), "grades"],
    queryFn: async () => (await unwrap(api.GET("/v1/learn/grades", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
}
