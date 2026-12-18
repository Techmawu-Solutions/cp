"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { Assessment, ID, Question } from "@/lib/types";

/** Assessments on the server (spec sections 35 to 38): the staff side. */

export type ApiAssessment = components["schemas"]["AssessmentResource"];
export type ApiQuestion = components["schemas"]["QuestionResource"];

/** What lists show beside each assessment, which the demo works out from its store. */
export interface AssessmentInfo {
  courseTitle: string;
  submitted: number;
  graded: number;
  questions: number;
}

/**
 * The stored file behind each picture address the server sent, so a picture
 * the builder kept goes back as its file id, wherever options were moved.
 */
const pictureFiles = new Map<string, ID>();
const remember = (p: { file_id: string; url: string | null } | null) => {
  if (p?.url) pictureFiles.set(p.url, p.file_id);
  return p?.url ?? null;
};

export const toQuestion = (q: ApiQuestion): Question => ({
  id: q.id,
  type: q.type,
  prompt: q.prompt,
  marks: q.marks,
  ...(q.options ? { options: q.options } : {}),
  ...(q.answer != null ? { answer: q.answer } : {}),
  ...(q.answers ? { answers: q.answers } : {}),
  ...(q.distractors ? { distractors: q.distractors } : {}),
  ...(q.tolerance != null ? { tolerance: q.tolerance } : {}),
  ...(q.image ? { image: remember(q.image) ?? "", imageFileId: q.image.file_id } : {}),
  ...(q.image_alt ? { imageAlt: q.image_alt } : {}),
  ...(q.option_images ? { optionImages: q.option_images.map(remember) } : {}),
  ...(q.pairs ? { pairs: q.pairs } : {}),
});

export const toAssessment = (schoolId: ID, a: ApiAssessment): Assessment => ({
  id: a.id,
  schoolId,
  sessionId: a.session_id,
  courseId: a.course_id,
  subjectId: a.subject_id,
  classId: a.class_id,
  teacherId: a.teacher_id,
  title: a.title,
  description: a.description ?? "",
  type: a.type,
  totalMarks: a.total_marks,
  ...(a.duration_minutes != null ? { durationMinutes: a.duration_minutes } : {}),
  dueDate: a.due_at,
  status: a.status,
  questions: (a.questions ?? []).map(toQuestion),
  shuffleQuestions: a.shuffle_questions,
  shuffleOptions: a.shuffle_options,
  ...(a.scorm_content_id ? { scormContentId: a.scorm_content_id } : {}),
  createdAt: a.created_at ?? a.due_at,
});

export const infoOf = (a: ApiAssessment): AssessmentInfo => ({ courseTitle: a.course_title, submitted: a.submitted_count, graded: a.graded_count, questions: a.question_count });

/** A picture as the server takes it: a new one as its data URL, a kept one by its file id. */
function picture(src: string | null | undefined, fileId?: ID | null): string | null {
  if (!src) return null;
  if (src.startsWith("data:")) return src;
  return pictureFiles.get(src) ?? fileId ?? null;
}

export function questionBody(q: Question) {
  return {
    type: q.type,
    prompt: q.prompt,
    marks: q.marks,
    options: q.options ?? null,
    answer: q.answer ?? null,
    answers: q.answers ?? null,
    distractors: q.distractors ?? null,
    tolerance: q.tolerance ?? null,
    image: picture(q.image, q.imageFileId),
    image_alt: q.imageAlt ?? null,
    option_images: q.optionImages ? q.optionImages.map((src) => picture(src)) : null,
    pairs: q.pairs ?? null,
  };
}

export const assessmentsKey = (schoolId: ID | null, sessionId: ID | null) => schoolKey(schoolId, "assessments", sessionId);

/** The session's assessments: a teacher's own courses, or the whole school's for school staff. */
export function useApiAssessments(schoolId: ID | null, sessionId: ID | null, filter: { courseId?: ID; type?: string | null } = {}) {
  return useQuery({
    queryKey: [...assessmentsKey(schoolId, sessionId), filter.courseId ?? null, filter.type ?? null],
    queryFn: async () => (await unwrap(api.GET("/v1/assessments", { params: { query: { ...(filter.courseId ? { course_id: filter.courseId } : {}), ...(filter.type ? { type: filter.type as Assessment["type"] } : {}) } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    placeholderData: keepPreviousData,
    retry: retryUnlessRefused,
  });
}

export function useApiAssessment(schoolId: ID | null, sessionId: ID | null, id: ID | null) {
  return useQuery({
    queryKey: [...assessmentsKey(schoolId, sessionId), "one", id],
    queryFn: async () => (await unwrap(api.GET("/v1/assessments/{assessment}", { params: { path: { assessment: id! } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!id,
    retry: retryUnlessRefused,
  });
}

export function useApiAssessmentResults(schoolId: ID | null, sessionId: ID | null, id: ID | null) {
  return useQuery({
    queryKey: [...assessmentsKey(schoolId, sessionId), "results", id],
    queryFn: async () => (await unwrap(api.GET("/v1/assessments/{assessment}/results", { params: { path: { assessment: id! } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!id,
    retry: retryUnlessRefused,
  });
}

/** Reads the assessments again after a change. */
export function useRefreshAssessments() {
  const qc = useQueryClient();
  return (schoolId: ID | null) => qc.invalidateQueries({ queryKey: schoolKey(schoolId, "assessments") });
}
