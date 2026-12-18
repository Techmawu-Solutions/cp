"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { toQuestion } from "@/lib/api/assessments";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { Assessment, ID, Question } from "@/lib/types";
import type { WorkState } from "@/lib/student";

/**
 * A student's assignments, quizzes and assessments on the server (spec
 * sections 36 and 37). Their copy has no answers in it: the server orders the
 * questions and options, sends ordering items shuffled and drag-the-words as a
 * word bank, marks the work and keeps a timed quiz's clock.
 */

export type ApiStudentWork = components["schemas"]["StudentWorkResource"];
export type ApiStudentPaper = components["schemas"]["StudentPaperResource"];
type Summary = Pick<ApiStudentWork, "id" | "title" | "description" | "type" | "course_id" | "total_marks" | "duration_minutes" | "due_at" | "status" | "scorm_content_id">;

/** The assessment fields the student's pages read, from the server's summary. */
export const workAssessment = (schoolId: ID, sessionId: ID, a: Summary, questions: Question[] = []): Assessment => ({
  id: a.id,
  schoolId,
  sessionId,
  courseId: a.course_id,
  subjectId: "",
  classId: "",
  teacherId: "",
  title: a.title,
  description: a.description ?? "",
  // The server sends only published or closed work, of the five types.
  type: a.type as Assessment["type"],
  totalMarks: a.total_marks,
  ...(a.duration_minutes != null ? { durationMinutes: a.duration_minutes } : {}),
  dueDate: a.due_at,
  status: a.status as Assessment["status"],
  questions,
  ...(a.scorm_content_id ? { scormContentId: a.scorm_content_id } : {}),
  createdAt: a.due_at,
});

/** A question in the student's copy: no answer in it. */
export const paperQuestion = (q: ApiStudentPaper["questions"][number]): Question => ({
  id: q.id,
  type: q.type,
  prompt: q.prompt,
  marks: q.marks,
  ...(q.options ? { options: q.options } : {}),
  ...(q.image?.url ? { image: q.image.url } : {}),
  ...(q.image_alt ? { imageAlt: q.image_alt } : {}),
  ...(q.option_images ? { optionImages: q.option_images.map((p) => p?.url ?? null) } : {}),
  ...(q.pairs ? { pairs: q.pairs } : {}),
  ...(q.bank ? { bank: q.bank } : {}),
});

/** The questions to show: with their answers once the work is graded and the assessment is over. */
export const paperQuestions = (p: ApiStudentPaper): Question[] => (p.key ? p.key.map(toQuestion) : p.questions.map(paperQuestion));

export type { WorkState };

const workKey = (schoolId: ID | null, sessionId: ID | null) => schoolKey(schoolId, "student-work", sessionId);
const on = (schoolId: ID | null, sessionId: ID | null) => usesApi("school") && !!schoolId && !!sessionId;

export function useApiStudentWork(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: workKey(schoolId, sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/learn/assessments", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

export function useApiStudentPaper(schoolId: ID | null, sessionId: ID | null, id: ID) {
  return useQuery({
    queryKey: [...workKey(schoolId, sessionId), id],
    queryFn: async () => (await unwrap(api.GET("/v1/learn/assessments/{assessment}", { params: { path: { assessment: id } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    // The answers the student is giving stay on the page; the copy itself doesn't change.
    refetchOnWindowFocus: false,
    retry: retryUnlessRefused,
  });
}

/** Starts a timed quiz's clock on the server and keeps the copy it sends back. */
export function useStartPaper(schoolId: ID | null, sessionId: ID | null, id: ID) {
  const qc = useQueryClient();
  return async () => {
    const { data } = await unwrap(api.POST("/v1/learn/assessments/{assessment}/start", { params: { path: { assessment: id } }, headers: scope(schoolId!, sessionId) }));
    qc.setQueryData([...workKey(schoolId, sessionId), id], data);
    return data;
  };
}

/** Hands the work in, once, and keeps the copy with the work and its marks. */
export function useSubmitPaper(schoolId: ID | null, sessionId: ID | null, id: ID) {
  const qc = useQueryClient();
  return async (body: { answers: Record<string, string>; text: string | null; file_id: ID | null }) => {
    const { data } = await unwrap(api.POST("/v1/learn/assessments/{assessment}/submission", { params: { path: { assessment: id } }, headers: scope(schoolId!, sessionId), body }));
    qc.setQueryData([...workKey(schoolId, sessionId), id], data);
    await qc.invalidateQueries({ queryKey: workKey(schoolId, sessionId), exact: true });
    return data;
  };
}
