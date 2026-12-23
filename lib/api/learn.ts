"use client";

import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ContentItem, ID } from "@/lib/types";

/**
 * The learning area on the server (cp spec sections 25, 29 and 57): what a
 * student sees of their courses, and their progress. Staff get the same view
 * as a preview.
 */

export type ApiLearnCourse = components["schemas"]["LearnCourseResource"];
export type ApiLearnItem = components["schemas"]["LearnItemResource"];
export type ApiLearnMaterial = components["schemas"]["LearnMaterialResource"];

export const toLearnItem = (courseId: ID, i: ApiLearnItem | ApiLearnMaterial, order: number, body?: string | null): ContentItem => ({
  id: i.id,
  moduleId: i.section_id,
  courseId,
  type: i.type,
  title: i.title,
  description: i.description ?? "",
  body: body ?? undefined,
  url: i.url ?? undefined,
  fileName: i.file?.name,
  fileSize: i.file?.size_bytes,
  durationMinutes: i.duration_minutes ?? undefined,
  refId: "assessment_id" in i ? (i.assessment_id ?? undefined) : undefined,
  order,
  published: true,
  // A package's lessons come with the player (lib/sources/scorm.ts).
  scorm: "scorm" in i && i.scorm ? { version: i.scorm.version, versionLabel: i.scorm.version_label, identifier: "", scos: [], lessons: i.scorm.lessons } : undefined,
  createdAt: i.created_at ?? "",
});

const on = (schoolId: ID | null, sessionId: ID | null) => usesApi("school") && !!schoolId && !!sessionId;
const learnKey = (schoolId: ID | null, ...rest: (string | null)[]) => schoolKey(schoolId, "learn", ...rest);

const learnCourses = (schoolId: ID | null, sessionId: ID | null, enabled: boolean) => ({
  queryKey: learnKey(schoolId, sessionId),
  queryFn: async () => unwrap(api.GET("/v1/learn/courses", { headers: scope(schoolId!, sessionId) })),
  enabled: on(schoolId, sessionId) && enabled,
  retry: retryUnlessRefused,
});

/** The student's subjects in the session, with how far they are. */
export function useApiLearnCourses(schoolId: ID | null, sessionId: ID | null, enabled = true) {
  return useQuery({ ...learnCourses(schoolId, sessionId, enabled), select: (body) => body.data });
}

/** Subjects the student is registered for that have no teacher yet, so nothing to open (one request with the list above). */
export function useApiLearnWaiting(schoolId: ID | null, sessionId: ID | null, enabled = true) {
  return useQuery({ ...learnCourses(schoolId, sessionId, enabled), select: (body) => body.waiting });
}

export function useApiLearnCourse(schoolId: ID | null, sessionId: ID | null, courseId: ID) {
  return useQuery({
    queryKey: learnKey(schoolId, sessionId, courseId),
    queryFn: async () => (await unwrap(api.GET("/v1/learn/courses/{course}", { params: { path: { course: courseId } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

/** A text lesson's body, which the course list leaves out. */
export function useApiLearnItem(schoolId: ID | null, sessionId: ID | null, itemId: ID, wanted: boolean) {
  return useQuery({
    queryKey: learnKey(schoolId, sessionId, "item", itemId),
    queryFn: async () => (await unwrap(api.GET("/v1/learn/items/{item}", { params: { path: { item: itemId } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId) && wanted,
    staleTime: 60_000,
    retry: retryUnlessRefused,
  });
}

/** A class library material in the course (spec section 25.3), with a text lesson's body. */
export function useApiLibraryItem(schoolId: ID | null, sessionId: ID | null, courseId: ID, materialId: ID, wanted: boolean) {
  return useQuery({
    queryKey: learnKey(schoolId, sessionId, courseId, "library", materialId),
    queryFn: async () => (await unwrap(api.GET("/v1/learn/courses/{course}/library/{libraryMaterial}", { params: { path: { course: courseId, libraryMaterial: materialId } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId) && wanted,
    staleTime: 60_000,
    retry: retryUnlessRefused,
  });
}

/** Where a class library document opens from, following the school's download rule. */
export function useApiLibraryFile(schoolId: ID | null, sessionId: ID | null, courseId: ID, materialId: ID, wanted: boolean) {
  return useQuery({
    queryKey: learnKey(schoolId, sessionId, courseId, "library-file", materialId),
    queryFn: async () => (await unwrap(api.GET("/v1/learn/courses/{course}/library/{libraryMaterial}/file", { params: { path: { course: courseId, libraryMaterial: materialId } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId) && wanted,
    // A new address would load the document again; this one lasts 15 minutes.
    staleTime: 10 * 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    retry: retryUnlessRefused,
  });
}

/** Records a completion, then shows it at once in the course and the subject list. `library`: a class library material. */
export async function completeOnServer(client: QueryClient, schoolId: ID, sessionId: ID | null, courseId: ID, itemId: ID, library = false): Promise<void> {
  const headers = scope(schoolId, sessionId);
  if (library) await unwrap(api.PUT("/v1/learn/courses/{course}/library/{libraryMaterial}/complete", { params: { path: { course: courseId, libraryMaterial: itemId } }, headers }));
  else await unwrap(api.PUT("/v1/learn/items/{item}/complete", { params: { path: { item: itemId } }, headers }));
  showCompleted(client, schoolId, sessionId, courseId, itemId);
}

/** Shows an item the server has recorded as complete, in the course and the subject list. */
export function showCompleted(client: QueryClient, schoolId: ID, sessionId: ID | null, courseId: ID, itemId: ID): void {
  client.setQueryData<ApiLearnCourse>(learnKey(schoolId, sessionId, courseId), (c) => (c && !c.done.includes(itemId) ? { ...c, done: [...c.done, itemId] } : c));
  void client.invalidateQueries({ queryKey: learnKey(schoolId, sessionId), exact: true });
}
