"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { NO_FILTERS, filterQuery, schoolAudienceProblem, type AnnouncementFilters, type SchoolAudience } from "@/lib/announcements";
import { useScope } from "@/lib/session";
import type { ID } from "@/lib/types";

/**
 * Announcements on the server (spec section 41.4): the school's, to everyone at
 * it or those chosen, each course's, to its students, in the session being
 * worked in, and the platform's to many schools.
 * Read when a page opens and every minute while it stays open.
 */

export type AnnouncementRow = paths["/v1/announcements"]["get"]["responses"][200]["content"]["application/json"]["data"][number];

const POLL = 60_000;
const key = (schoolId: ID | null) => schoolKey(schoolId, "announcements");

export interface NewAnnouncement {
  title: string;
  body: string;
  email: boolean;
}

/** One to send from a form: now, or at `at`. The key keeps a double click from sending it twice. */
export interface OutgoingAnnouncement extends NewAnnouncement {
  at: string | null;
  requestKey: string;
}

/** What the reader sees: the platform's announcements, the school's that were for them, and their courses'. */
export function useAnnouncements(filters: AnnouncementFilters = NO_FILTERS) {
  const client = useQueryClient();
  const { schoolId, sessionId } = useScope();
  const query = useQuery({
    queryKey: [...key(schoolId), "mine", sessionId, filters],
    queryFn: async () => unwrap(api.GET("/v1/announcements", { headers: scope(schoolId!, sessionId), params: { query: { ...filterQuery(filters), from: (filters.from || undefined) as "platform" | "school" | "courses" | undefined } } })),
    // A new school with no session yet still reads the platform's.
    enabled: usesApi("school") && !!schoolId,
    placeholderData: keepPreviousData,
    // A dashboard asks before its card appears; the card then uses that answer.
    staleTime: 2_000,
    refetchInterval: POLL,
    retry: retryUnlessRefused,
  });
  const refresh = () => client.invalidateQueries({ queryKey: key(schoolId) });
  return {
    query,
    rows: query.data?.data ?? [],
    canPostSchool: !!query.data?.meta.can_post_school,
    /** The school's, to the audience chosen. */
    post: async (a: OutgoingAnnouncement, audience: SchoolAudience) => {
      const { at, requestKey, ...words } = a;
      await unwrap(api.POST("/v1/announcements", { headers: scope(schoolId!, sessionId), body: { ...words, ...audience, scheduled_at: at, request_key: requestKey } }));
      await refresh();
    },
    remove: async (id: ID) => {
      await unwrap(api.DELETE("/v1/announcements/{announcement}", { headers: scope(schoolId!, sessionId), params: { path: { announcement: id } } }));
      await refresh();
    },
  };
}

/** The session's year groups, programmes and classes to narrow one to. */
export function useAnnouncementChoices() {
  const { schoolId, sessionId } = useScope();
  return useQuery({
    queryKey: [...key(schoolId), "choices", sessionId],
    queryFn: async () => (await unwrap(api.GET("/v1/announcements/choices", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
}

/** How many people an audience is now. */
export function useSchoolReach(audience: SchoolAudience) {
  const { schoolId, sessionId } = useScope();
  return useQuery({
    queryKey: [...key(schoolId), "reach", sessionId, audience],
    queryFn: async () => (await unwrap(api.POST("/v1/announcements/reach", { headers: scope(schoolId!, sessionId), body: audience }))).data,
    enabled: usesApi("school") && !!schoolId && !!sessionId && schoolAudienceProblem(audience) === null,
    retry: retryUnlessRefused,
  });
}

/** One course's announcements, for its students, its teacher and school staff. */
export function useCourseAnnouncements(courseId: ID) {
  const client = useQueryClient();
  const { schoolId } = useScope();
  const query = useQuery({
    queryKey: [...key(schoolId), "course", courseId],
    queryFn: async () => unwrap(api.GET("/v1/courses/{course}/announcements", { headers: scope(schoolId!), params: { path: { course: courseId } } })),
    enabled: usesApi("school") && !!schoolId,
    refetchInterval: POLL,
    retry: retryUnlessRefused,
  });
  const refresh = () => client.invalidateQueries({ queryKey: key(schoolId) });
  return {
    query,
    rows: query.data?.data ?? [],
    canPost: !!query.data?.meta.can_post,
    post: async (a: NewAnnouncement) => {
      await unwrap(api.POST("/v1/announcements", { headers: scope(schoolId!), body: { ...a, course_id: courseId } }));
      await refresh();
    },
    remove: async (id: ID) => {
      await unwrap(api.DELETE("/v1/announcements/{announcement}", { headers: scope(schoolId!), params: { path: { announcement: id } } }));
      await refresh();
    },
  };
}
