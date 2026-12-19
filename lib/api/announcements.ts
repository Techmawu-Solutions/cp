"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { useScope } from "@/lib/session";
import type { ID } from "@/lib/types";

/**
 * Announcements on the server (spec section 41): the school's, to everyone at
 * it, and each course's, to its students, in the session being worked in.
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

/** What the reader sees: the school's announcements and their courses'. */
export function useAnnouncements() {
  const client = useQueryClient();
  const { schoolId, sessionId } = useScope();
  const query = useQuery({
    queryKey: [...key(schoolId), "mine", sessionId],
    queryFn: async () => unwrap(api.GET("/v1/announcements", { headers: scope(schoolId!, sessionId) })),
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    refetchInterval: POLL,
    retry: retryUnlessRefused,
  });
  const refresh = () => client.invalidateQueries({ queryKey: key(schoolId) });
  return {
    query,
    rows: query.data?.data ?? [],
    canPostSchool: !!query.data?.meta.can_post_school,
    /** To everyone at the school. */
    post: async (a: NewAnnouncement) => {
      await unwrap(api.POST("/v1/announcements", { headers: scope(schoolId!, sessionId), body: a }));
      await refresh();
    },
    remove: async (id: ID) => {
      await unwrap(api.DELETE("/v1/announcements/{announcement}", { headers: scope(schoolId!, sessionId), params: { path: { announcement: id } } }));
      await refresh();
    },
  };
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
