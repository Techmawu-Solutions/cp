"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { Assessment, DocumentMark, ID, Question, Submission } from "@/lib/types";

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
  ...(q.bank_question_id ? { bankId: q.bank_question_id } : {}),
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
  return { ...questionFields(q), bank_question_id: q.bankId ?? null };
}

/** The question itself, as an assessment and the question bank both take it. */
export function questionFields(q: Question) {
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

/** One student's work as staff grade it (spec section 37.2). */
export type ApiSubmission = components["schemas"]["SubmissionResource"];
type ApiMark = ApiSubmission["document_marks"][number];

export const toDocumentMarks = (marks: ApiMark[]): DocumentMark[] =>
  marks.map((m) => ({ id: m.id, page: m.page, x: m.x, y: m.y, ...(m.w != null ? { w: m.w } : {}), ...(m.h != null ? { h: m.h } : {}), kind: m.kind, ...(m.text != null ? { text: m.text } : {}), createdAt: m.created_at }));

/** The work in the shape cp's grading screens read. */
export const toSubmission = (s: ApiSubmission): Submission => ({
  id: s.id,
  assessmentId: s.assessment_id,
  studentId: s.student.id,
  submittedAt: s.submitted_at,
  answers: Object.fromEntries(Object.entries(s.answers).filter((e): e is [string, string] => e[1] != null)),
  ...(s.file ? { fileName: s.file.name } : {}),
  ...(s.text ? { text: s.text } : {}),
  score: s.score,
  ...(s.feedback ? { feedback: s.feedback } : {}),
  marks: toDocumentMarks(s.document_marks),
  ...(s.graded_at ? { gradedAt: s.graded_at } : {}),
  status: s.status,
});

export function useApiSubmission(schoolId: ID | null, sessionId: ID | null, id: ID | null) {
  return useQuery({
    queryKey: [...assessmentsKey(schoolId, sessionId), "submission", id],
    queryFn: async () => (await unwrap(api.GET("/v1/submissions/{submission}", { params: { path: { submission: id! } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!id,
    // Marks being made stay on the page; reading them again mid-way would undo the newest.
    refetchOnWindowFocus: false,
    retry: retryUnlessRefused,
  });
}

export async function gradeOnServer(schoolId: ID, sessionId: ID | null, id: ID, score: number, feedback: string) {
  return (await unwrap(api.PUT("/v1/submissions/{submission}/grade", { params: { path: { submission: id } }, headers: scope(schoolId, sessionId), body: { score, feedback: feedback || null } }))).data;
}

/**
 * Saves the marks on a document a moment after the last change, one save at a
 * time, always the newest list. `flush` sends what's waiting at once.
 */
export function markSaver(schoolId: ID, sessionId: ID | null, id: ID, onError: (e: unknown) => void) {
  let waiting: DocumentMark[] | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> = Promise.resolve();
  const send = () => {
    timer = null;
    const marks = waiting;
    waiting = null;
    if (!marks) return running;
    running = running.then(async () => {
      try {
        await unwrap(api.PUT("/v1/submissions/{submission}/document-marks", { params: { path: { submission: id } }, headers: scope(schoolId, sessionId), body: { marks: marks.map((m) => ({ page: m.page, x: m.x, y: m.y, w: m.w ?? null, h: m.h ?? null, kind: m.kind, text: m.text ?? null, created_at: m.createdAt })) } }));
      } catch (e) {
        onError(e);
      }
    });
    return running;
  };
  return {
    save(marks: DocumentMark[]) {
      waiting = marks;
      if (timer) clearTimeout(timer);
      timer = setTimeout(send, 700);
    },
    flush() {
      if (timer) clearTimeout(timer);
      return send();
    },
  };
}
