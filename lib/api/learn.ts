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

export const toLearnItem = (courseId: ID, i: ApiLearnItem, order: number, body?: string | null): ContentItem => ({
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
  order,
  published: true,
  createdAt: i.created_at ?? "",
});

const on = (schoolId: ID | null, sessionId: ID | null) => usesApi("school") && !!schoolId && !!sessionId;
const learnKey = (schoolId: ID | null, ...rest: (string | null)[]) => schoolKey(schoolId, "learn", ...rest);

/** The student's subjects in the session, with how far they are. */
export function useApiLearnCourses(schoolId: ID | null, sessionId: ID | null, enabled = true) {
  return useQuery({
    queryKey: learnKey(schoolId, sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/learn/courses", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId) && enabled,
    retry: retryUnlessRefused,
  });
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

/** Records a completion, then shows it at once in the course and the subject list. */
export async function completeOnServer(client: QueryClient, schoolId: ID, sessionId: ID | null, courseId: ID, itemId: ID): Promise<void> {
  await unwrap(api.PUT("/v1/learn/items/{item}/complete", { params: { path: { item: itemId } }, headers: scope(schoolId, sessionId) }));
  client.setQueryData<ApiLearnCourse>(learnKey(schoolId, sessionId, courseId), (c) => (c && !c.done.includes(itemId) ? { ...c, done: [...c.done, itemId] } : c));
  void client.invalidateQueries({ queryKey: learnKey(schoolId, sessionId), exact: true });
}
