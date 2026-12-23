"use client";

import { useQuery } from "@tanstack/react-query";
import type { components } from "@/lib/api/schema";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { CONNECTION_PROBLEM } from "@/lib/errors";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ContentItem, Course, CourseModule, ID } from "@/lib/types";

/**
 * A school's courses on the server (cp spec sections 25 to 29): the staff
 * side, with every section and item, drafts included.
 */

export type ApiCourse = components["schemas"]["CourseResource"];
export type ApiSection = components["schemas"]["SectionResource"];
export type ApiItem = components["schemas"]["ContentItemResource"];

interface In {
  schoolId: ID;
  sessionId: ID;
}

export const toCourse = (at: In, c: ApiCourse): Course => ({
  id: c.id,
  ...at,
  subjectId: c.subject.id,
  classId: c.class.id,
  teacherId: c.teacher.id,
  title: c.title,
  description: c.description ?? "",
  sectionLabel: c.section_label,
});

export const toSection = (courseId: ID, s: ApiSection, order: number): CourseModule => ({
  id: s.id,
  courseId,
  title: s.title,
  description: s.description ?? "",
  order,
  published: s.published,
  availableFrom: s.available_from ?? undefined,
});

export const toItem = (i: ApiItem, order: number): ContentItem => ({
  id: i.id,
  moduleId: i.section_id,
  courseId: i.course_id,
  type: i.type,
  title: i.title,
  description: i.description ?? "",
  body: i.body ?? undefined,
  url: i.url ?? undefined,
  fileName: i.file?.name,
  fileSize: i.file?.size_bytes,
  durationMinutes: i.duration_minutes ?? undefined,
  // An assignment, quiz or assessment item opens this assessment (spec section 26).
  refId: i.assessment_id ?? undefined,
  order,
  published: i.published,
  availableFrom: i.available_from ?? undefined,
  learningOutcomes: i.learning_outcomes?.length ? i.learning_outcomes : undefined,
  learningIndicators: i.learning_indicators?.length ? i.learning_indicators : undefined,
  outcomesUpdatedAt: i.outcomes_updated_at ?? undefined,
  // A package's lessons come with the player (lib/sources/scorm.ts).
  scorm: i.scorm ? { version: i.scorm.version, versionLabel: i.scorm.version_label, identifier: "", scos: [], countsInGradebook: i.scorm.counts_in_gradebook, lessons: i.scorm.lessons } : undefined,
  createdAt: i.created_at ?? "",
});

const on = (schoolId: ID | null, sessionId: ID | null) => usesApi("school") && !!schoolId && !!sessionId;

/** The session's courses: a teacher gets the ones they teach. */
export function useApiCourses(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "courses", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/courses", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

export const courseKey = (schoolId: ID | null, sessionId: ID | null, id: ID) => schoolKey(schoolId, "courses", sessionId, id);

/** One course with its sections and everything in them. */
export function useApiCourse(schoolId: ID | null, sessionId: ID | null, id: ID) {
  return useQuery({
    queryKey: courseKey(schoolId, sessionId, id),
    queryFn: async () => (await unwrap(api.GET("/v1/courses/{course}", { params: { path: { course: id } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

/** Where a lesson's file opens, for a few minutes. Not kept: the address runs out. */
export function useApiItemFile(schoolId: ID | null, sessionId: ID | null, itemId: ID, wanted: boolean) {
  return useQuery({
    queryKey: schoolKey(schoolId, "item-file", sessionId, itemId),
    queryFn: async () => (await unwrap(api.GET("/v1/content-items/{item}/file", { params: { path: { item: itemId } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId) && wanted,
    // A new address would load the document again; this one lasts 15 minutes.
    staleTime: 10 * 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    retry: retryUnlessRefused,
  });
}

/** Each teacher's lessons with and without learning outcomes and indicators. */
export function useApiOutcomes(schoolId: ID | null, sessionId: ID | null, enabled: boolean) {
  return useQuery({
    queryKey: schoolKey(schoolId, "learning-outcomes", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/learning-outcomes", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId) && enabled,
    retry: retryUnlessRefused,
  });
}

/** One teacher's lessons, in course order. */
export function useApiTeacherOutcomes(schoolId: ID | null, sessionId: ID | null, teacherId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "learning-outcomes", sessionId, teacherId),
    queryFn: async () => (await unwrap(api.GET("/v1/learning-outcomes/{teacher}", { params: { path: { teacher: teacherId! } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId) && !!teacherId,
    retry: retryUnlessRefused,
  });
}

/**
 * Sends a file to storage (cpback BACKEND_PLAN.md section 11): the server
 * says where to put it, the browser sends the bytes there, and the server
 * checks what arrived. Answers with the file's id.
 */
export async function uploadFile(schoolId: ID, sessionId: ID | null, file: File, onProgress?: (share: number) => void, purpose: "document" | "scorm" | "submission" | "live" = "document"): Promise<ID> {
  const headers = scope(schoolId, sessionId);
  const { data } = await unwrap(api.POST("/v1/files", { headers, body: { name: file.name, size_bytes: file.size, purpose } }));
  await sendBytes(data.upload.url, data.upload.headers, file, onProgress);
  await unwrap(api.POST("/v1/files/{file}/complete", { params: { path: { file: data.id } }, headers }));
  return data.id;
}

/** PUT with progress: fetch can't report how much of a body has gone. */
export function sendBytes(url: string, headers: Record<string, string>, file: File, onProgress?: (share: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // Storage answers in XML or not at all.
      }
      const e = (body as { error?: { code?: string; message?: string } } | null)?.error;
      reject(new ApiError(xhr.status, e?.code ?? "UPLOAD_FAILED", e?.message ?? "The file couldn't be uploaded. Try again."));
    };
    xhr.onerror = () => reject(new ApiError(0, "NETWORK", CONNECTION_PROBLEM));
    xhr.send(file);
  });
}
