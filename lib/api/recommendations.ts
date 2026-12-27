"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { schoolKey, scope } from "@/lib/api/workspace";
import type { MoocCourse, MoocRecommendation, MoocReasonCode } from "@/lib/mooc";
import type { ID } from "@/lib/types";

/** Open recommendations on the server (cp spec section 49.2). */

export interface ApiRecommendations {
  enabled: boolean;
  level: string | null;
  subjects: { code: string; name: string }[];
  interests: string[];
  hidden: string[];
  items: {
    slug: string;
    title: string;
    provider: string;
    level: MoocCourse["level"];
    hours: number;
    price?: { free: boolean };
    offline: boolean;
    url?: string;
    subjects: string[];
    reason: { code: MoocReasonCode; subject: string; text: string };
  }[];
}

const recKey = (schoolId: ID | null, sessionId: ID | null) => schoolKey(schoolId, "recommendations", sessionId);

export function asRecommendation(item: ApiRecommendations["items"][number]): MoocRecommendation {
  const course: MoocCourse = {
    id: item.slug,
    slug: item.slug,
    title: item.title,
    provider: item.provider,
    summary: "",
    subjects: item.subjects,
    topic: "",
    levels: ["SHS1", "SHS3"],
    level: item.level,
    hours: item.hours,
    free: item.price?.free ?? true,
    offline: item.offline,
    sizeMb: 0,
    outline: [],
  };
  return { course, subject: item.reason.subject, reason: { code: item.reason.code, text: item.reason.text }, score: 0 };
}

export function useApiRecommendations(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: recKey(schoolId, sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/me/recommendations", { headers: scope(schoolId!, sessionId) }))).data as ApiRecommendations,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    // An extra on the page: the page is ready without it.
    meta: { quiet: true },
    retry: false,
  });
}

export function useSaveSubjectInterests(schoolId: ID | null, sessionId: ID | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: { interests: string[]; hidden: string[] }) =>
      (await unwrap(api.PUT("/v1/me/subject-interests", { headers: scope(schoolId!, sessionId), body }))).data as ApiRecommendations,
    onSuccess: (data) => client.setQueryData(recKey(schoolId, sessionId), data),
  });
}
