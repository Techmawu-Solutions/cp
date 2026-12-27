"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";
import type { TutorConfidence, TutorGoal, TutorStyle } from "@/lib/tutor/types";

/** Katon AI Tutor on the server (cp spec section 30.3). The browser never sends the tutor's knowledge. */

export interface ApiTutorChat {
  course_id: ID;
  subject: string;
  level: string | null;
  closed: boolean;
  profile: { style: TutorStyle; goal: TutorGoal } | null;
  chat: { id: ID; confidence: TutorConfidence | null; struggles: string | null } | null;
  learner: {
    style?: TutorStyle;
    goal?: TutorGoal;
    confidence?: TutorConfidence;
    struggles?: string;
    lessonsDone: number;
    lessonsTotal: number;
    nextLessonId?: string | null;
    average?: number | null;
    marked: number;
    missed: { workId: string; workTitle: string; number: number; prompt: string }[];
    dueSoon: { workId: string; title: string; dueDate: string; submitted: boolean }[];
  };
  /** Whether an AI model answers; without one, simple answers come from the lessons. */
  ai_connected?: boolean;
  messages: { id: ID; role: "student" | "tutor"; text: string; kind: string | null; refs: { kind: "lesson" | "work"; id: ID; title: string; href: string }[]; engine: string | null; created_at: string | null }[];
}

const on = (schoolId: ID | null, sessionId: ID | null) => usesApi("school") && !!schoolId && !!sessionId;
const tutorKey = (schoolId: ID | null, ...rest: (string | null)[]) => schoolKey(schoolId, "tutor", ...rest);

export function useApiTutorChat(schoolId: ID | null, sessionId: ID | null, courseId: ID | undefined) {
  return useQuery({
    queryKey: tutorKey(schoolId, sessionId, courseId ?? null),
    queryFn: async () => (await unwrap(api.GET("/v1/tutor/chats/{course}", { params: { path: { course: courseId! } }, headers: scope(schoolId!, sessionId) }))).data as ApiTutorChat,
    enabled: on(schoolId, sessionId) && !!courseId,
    retry: retryUnlessRefused,
  });
}

export function useSaveTutorIntake(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { courseId: ID; style: TutorStyle; goal: TutorGoal; confidence: TutorConfidence; struggles?: string }) =>
      (await unwrap(api.PUT("/v1/tutor/intake/{course}", { params: { path: { course: input.courseId } }, headers: scope(schoolId!, sessionId), body: { style: input.style, goal: input.goal, confidence: input.confidence, struggles: input.struggles ?? null } }))).data as ApiTutorChat,
    onSuccess: (data) => client.setQueryData(tutorKey(schoolId, sessionId, data.course_id), data),
  });
}

export function useAskTutor(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { courseId: ID; message?: string; opening?: boolean }) =>
      (await unwrap(api.POST("/v1/tutor/messages", { headers: scope(schoolId!, sessionId), body: { course_id: input.courseId, message: input.message ?? "", opening: !!input.opening } }))).data as unknown as { reply: ApiTutorChat["messages"][number]; chat: ApiTutorChat },
    onSuccess: (data) => client.setQueryData(tutorKey(schoolId, sessionId, data.chat.course_id), data.chat),
  });
}

export function useClearTutorChat(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (courseId: ID) => {
      await unwrap(api.DELETE("/v1/tutor/chats/{course}", { params: { path: { course: courseId } }, headers: scope(schoolId!, sessionId) }));
      return courseId;
    },
    onSuccess: (courseId) => client.invalidateQueries({ queryKey: tutorKey(schoolId, sessionId, courseId) }),
  });
}
