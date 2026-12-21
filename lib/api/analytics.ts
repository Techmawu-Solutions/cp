"use client";

import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { Aggregate } from "@/lib/analytics";
import type { LiveAnalytics } from "@/components/analytics/scope-analytics";
import type { ID } from "@/lib/types";

export type AnalyticsBreakdown = Aggregate & { id: string; name: string; sub?: string; code?: string };

export type PlatformAnalytics = Aggregate &
  LiveAnalytics & {
    level: string;
    title: string;
    country: { id: string; code: string; name: string; region_label: string; district_label: string; currency: string } | null;
    place?: {
      id: string;
      name: string;
      short_name?: string;
      capital?: string;
      region?: { id: string; name: string } | null;
      district?: { id: string; name: string } | null;
    };
    breakdown: AnalyticsBreakdown[];
  };

export type SchoolAnalytics = Aggregate &
  LiveAnalytics & {
    school: { id: string; name: string };
    session_label: string;
    by_class: { id: string; label: string; average: number }[];
    by_programme: { id: string; label: string; average: number }[];
    by_subject: { id: string; label: string; average: number }[];
  };

export type TeacherAnalytics = {
  students: number;
  classes_conducted: number;
  hours: number;
  content: number;
  assessments: number;
  graded: number;
  courses: { id: string; label: string; average: number; pass: number; completion: number }[];
  daily: { date: string; label: string; value: number }[];
};

type Raw = Record<string, unknown>;

function figures(raw: Raw): Aggregate & LiveAnalytics {
  const n = (k: string) => Number(raw[k] ?? 0);
  return {
    schools: n("schools"),
    activeSchools: n("active_schools"),
    students: n("students"),
    teachers: n("teachers"),
    activeStudents: n("active_students"),
    activeTeachers: n("active_teachers"),
    liveClasses: n("live_classes"),
    assignments: n("assignments"),
    quizzes: n("quizzes"),
    engagement: n("engagement"),
    daily: (raw.daily as LiveAnalytics["daily"]) ?? [],
    monthly: (raw.monthly as LiveAnalytics["monthly"]) ?? [],
    weekly: (raw.weekly as LiveAnalytics["weekly"]) ?? [],
    dau: n("dau"),
    mau: n("mau"),
    submissions: n("submissions"),
    courseActivity: n("course_activity"),
    liveUsage: n("live_usage"),
    studentActivity: n("student_activity"),
    teacherActivity: n("teacher_activity"),
    bands: ((raw.engagement_bands as { name: string; value: number }[]) ?? []).map((b) => ({ name: b.name, value: b.value })),
  };
}

function platform(raw: Raw): PlatformAnalytics {
  const breakdown = ((raw.breakdown as Raw[]) ?? []).map((r) => ({
    ...figures({ ...r, daily: [], monthly: [], weekly: [], engagement_bands: [] }),
    id: String(r.id),
    name: String(r.name),
    sub: r.sub == null ? undefined : String(r.sub),
    code: r.code == null ? undefined : String(r.code),
  }));
  return {
    ...figures(raw),
    level: String(raw.level ?? ""),
    title: String(raw.title ?? ""),
    country: (raw.country as PlatformAnalytics["country"]) ?? null,
    place: raw.place as PlatformAnalytics["place"],
    breakdown,
  };
}

export function useSchoolAnalytics(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "analytics-school", sessionId),
    queryFn: async () => {
      const raw = (await unwrap(api.GET("/v1/analytics/school", { headers: scope(schoolId!, sessionId) }))).data as unknown as Raw;
      return {
        ...figures(raw),
        school: raw.school as SchoolAnalytics["school"],
        session_label: String(raw.session_label ?? ""),
        by_class: (raw.by_class as SchoolAnalytics["by_class"]) ?? [],
        by_programme: (raw.by_programme as SchoolAnalytics["by_programme"]) ?? [],
        by_subject: (raw.by_subject as SchoolAnalytics["by_subject"]) ?? [],
      } satisfies SchoolAnalytics;
    },
    enabled: !!schoolId,
    retry: retryUnlessRefused,
  });
}

export function useTeacherAnalytics(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "analytics-teacher", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/analytics/teacher", { headers: scope(schoolId!, sessionId) }))).data as unknown as TeacherAnalytics,
    enabled: !!schoolId,
    retry: retryUnlessRefused,
  });
}

export function usePlatformAnalytics(path: "global" | "countries" | "regions" | "districts" | "schools", countryId?: string | null) {
  return useQuery({
    queryKey: ["analytics", path, countryId ?? ""],
    queryFn: async () => {
      const query = countryId ? { country_id: countryId } : undefined;
      const call =
        path === "global"
          ? api.GET("/v1/analytics/global")
          : path === "countries"
            ? api.GET("/v1/analytics/countries")
            : path === "regions"
              ? api.GET("/v1/analytics/regions", { params: { query } })
              : path === "districts"
                ? api.GET("/v1/analytics/districts", { params: { query } })
                : api.GET("/v1/analytics/schools", { params: { query } });
      return platform((await unwrap(call)).data as unknown as Raw);
    },
    retry: retryUnlessRefused,
  });
}

export function usePlatformAnalyticsOne(kind: "countries" | "regions" | "districts" | "schools", id: string | null) {
  return useQuery({
    queryKey: ["analytics", kind, id],
    queryFn: async () => {
      const call =
        kind === "countries"
          ? api.GET("/v1/analytics/countries/{country}", { params: { path: { country: id! } } })
          : kind === "regions"
            ? api.GET("/v1/analytics/regions/{region}", { params: { path: { region: id! } } })
            : kind === "districts"
              ? api.GET("/v1/analytics/districts/{district}", { params: { path: { district: id! } } })
              : api.GET("/v1/analytics/schools/{school}", { params: { path: { school: id! } } });
      return platform((await unwrap(call)).data as unknown as Raw);
    },
    enabled: !!id,
    retry: retryUnlessRefused,
  });
}
