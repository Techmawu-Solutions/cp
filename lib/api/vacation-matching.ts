"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

export type MatchingPair = {
  class_id: string;
  /** The year group, also for one of its teaching groups. */
  class_name: string;
  /** Older servers leave these out. */
  teaching_group?: boolean;
  split?: boolean;
  programmes?: { id: string; name: string; students: number }[];
  subject_id: string;
  subject_name: string;
  subject_code: string;
  students: number;
  teacher_id: string | null;
  teacher_name: string | null;
};

export type MatchingTeacher = {
  id: string;
  user_id: string;
  name: string;
  specialization: string | null;
  load: number;
  home_school_name: string | null;
  avatar_color: string;
};

export type RankedTeacher = {
  id: string;
  name: string;
  specialization: string | null;
  match: boolean;
  load: number;
};

export type MatchingScreen = {
  session_id: string;
  /** Whether the public Vacation Classes page lists this batch's teachers. */
  show_teachers: boolean;
  unmatched: number;
  pairs: MatchingPair[];
  teachers: MatchingTeacher[];
  ranking: { subject_id: string; subject_name: string; subject_code: string; teachers: RankedTeacher[] }[];
};

export type LinkableTeacher = {
  user_id: string;
  name: string;
  specialization: string | null;
  school_name: string;
};

export function useServerMatching(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  const key = schoolKey(schoolId, "vacation-matching", sessionId);
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/matching", { headers: scope(schoolId!, sessionId) }))).data as MatchingScreen,
    enabled: !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  const refresh = () => client.invalidateQueries({ queryKey: key });
  return {
    query,
    assign: async (subjectId: string, teacherId: string, classIds: string[]) => {
      await unwrap(api.PUT("/v1/subjects/{subject}/teacher", { headers: scope(schoolId!, sessionId), params: { path: { subject: subjectId } }, body: { teacher_id: teacherId, class_ids: classIds } }));
      await refresh();
    },
    split: async (classId: string, subjectId: string, programmeIds: string[], teacherId: string) => {
      await unwrap(api.POST("/v1/vacation/matching/split", { headers: scope(schoolId!, sessionId), body: { class_id: classId, subject_id: subjectId, programme_ids: programmeIds, teacher_id: teacherId } }));
      await refresh();
    },
    unsplit: async (classId: string, subjectId: string) => {
      await unwrap(api.POST("/v1/vacation/matching/unsplit", { headers: scope(schoolId!, sessionId), body: { class_id: classId, subject_id: subjectId } }));
      await refresh();
    },
    autoMatch: async () => {
      const result = await unwrap(api.POST("/v1/vacation/batches/{batch}/auto-match", { headers: scope(schoolId!, sessionId), params: { path: { batch: sessionId! } } }));
      await refresh();
      return (result.data as { matched: number }).matched;
    },
    link: async (userId: string) => {
      await unwrap(api.POST("/v1/vacation/teachers", { headers: scope(schoolId!, sessionId), body: { user_id: userId } }));
      await refresh();
    },
    showTeachers: async (show: boolean) => {
      await unwrap(api.PUT("/v1/vacation/batches/{batch}/public-teachers", { headers: scope(schoolId!, sessionId), params: { path: { batch: sessionId! } }, body: { show } }));
      await refresh();
    },
  };
}

export function useLinkableTeachers(schoolId: ID | null, q: string, open: boolean) {
  return useQuery({
    queryKey: schoolKey(schoolId, "vacation-teacher-candidates", q),
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/teachers/candidates", { headers: scope(schoolId!) }))).data as LinkableTeacher[],
    enabled: !!schoolId && open,
    retry: retryUnlessRefused,
  });
}
