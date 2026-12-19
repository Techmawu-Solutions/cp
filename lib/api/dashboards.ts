"use client";

import { useQuery } from "@tanstack/react-query";
import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { AuditLog, ID } from "@/lib/types";

/**
 * The role dashboards on the server (cpback BACKEND_PLAN.md section 8.1): one
 * request each, refreshed every few minutes while the page is open. Recent
 * activity comes from the audit log.
 */

type Paths = import("@/lib/api/schema").paths;
export type ApiPlatformOverview = Paths["/v1/platform/overview"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type ApiSchoolOverview = Paths["/v1/workspace/overview"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type ApiTeaching = Paths["/v1/me/teaching"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type { components };

const FRESH = 2 * 60_000;

/** The Super Administrator's dashboard, or a Country Administrator's for their country. */
export function useApiPlatformOverview() {
  return useQuery({
    queryKey: ["platform", "overview"],
    queryFn: async () => (await unwrap(api.GET("/v1/platform/overview"))).data,
    enabled: usesApi("schools"),
    staleTime: FRESH,
    retry: retryUnlessRefused,
  });
}

/** The school's dashboard for the session on screen. */
export function useApiSchoolOverview(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "overview", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/workspace/overview", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    staleTime: FRESH,
    retry: retryUnlessRefused,
  });
}

/** The signed-in teacher's dashboard for the session on screen. */
export function useApiTeaching(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "teaching", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/me/teaching", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    staleTime: FRESH,
    retry: retryUnlessRefused,
  });
}

/**
 * The latest audit entries the viewer may see, newest first, in cp's AuditLog
 * shape: everything they reach, or one school's.
 */
export function useApiRecentActivity(schoolId: ID | null, enabled = true) {
  return useQuery({
    queryKey: ["audit", "recent", schoolId],
    queryFn: async (): Promise<AuditLog[]> =>
      (await unwrap(api.GET("/v1/audit-logs", { params: { query: { per_page: 8, ...(schoolId ? { school_id: schoolId } : {}) } } }))).data.map((l) => ({
        id: l.id,
        at: l.at,
        actorId: l.actor_id ?? "",
        actorName: l.actor_name,
        schoolId: l.school_id,
        action: l.action,
        target: l.target,
        category: l.category as AuditLog["category"],
      })),
    enabled: usesApi("schools") || usesApi("school") ? enabled : false,
    staleTime: FRESH,
    retry: retryUnlessRefused,
  });
}

/** "1 Dec" for a chart's day, "Dec 26" for its month, as the demo's series label them. */
export const dayLabel = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const monthLabel = (month: string) => new Date(`${month}-01T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
