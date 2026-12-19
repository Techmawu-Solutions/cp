"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { useSettled } from "@/lib/api/audit-logs";
import { retryUnlessRefused } from "@/lib/api/workspace";
import type { TableQuery } from "@/components/tables/data-table";
import type { ID } from "@/lib/types";

/**
 * The Super Administrator's cross-school, read-only pages on the server
 * (cpback GET platform/academic/*, platform/assessments*, platform/learning-outcomes*):
 * a page at a time, searched, filtered and sorted there, so they hold up with
 * thousands of schools.
 */

type Paths = import("@/lib/api/schema").paths;
type Data<P extends keyof Paths> = Paths[P] extends { get: { responses: { 200: { content: { "application/json": { data: infer D } } } } } } ? D : never;

export type AcademicKind = "sessions" | "programmes" | "classes" | "subjects";
export type SessionRow = Data<"/v1/platform/academic/sessions">[number];
export type ProgrammeRow = Data<"/v1/platform/academic/programmes">[number];
export type ClassRow = Data<"/v1/platform/academic/classes">[number];
export type SubjectRow = Data<"/v1/platform/academic/subjects">[number];
export type AssessmentRow = Data<"/v1/platform/assessments">[number];
export type ResultRow = Data<"/v1/platform/assessments/results">[number];
export type SchoolOutcomeRow = Data<"/v1/platform/learning-outcomes">[number];

export const OVERVIEW_PAGE = 50;

/** cp's column key => the server's sort, for each list. */
export const ACADEMIC_SORTS: Record<AcademicKind, Record<string, string>> = {
  sessions: { school: "school", start: "start", name: "name" },
  programmes: { name: "name", school: "school", classes: "classes" },
  classes: { name: "name", school: "school", students: "students" },
  subjects: { name: "name", school: "school", enrolled: "enrolled" },
};
export const ASSESSMENT_SORTS: Record<string, string> = { title: "title", due: "due", school: "school", subs: "submitted" };
export const RESULT_SORTS: Record<string, string> = { t: "title", g: "graded", avg: "average", pass: "pass" };
export const OUTCOME_SORTS: Record<string, string> = { name: "name", lessons: "lessons", pct: "percent" };

const picked = (query: TableQuery, key: string) => (query.filters[key] && query.filters[key] !== "__all" ? query.filters[key] : undefined);

/** The query string a table asks for: search, the named filters and the sort. */
function useAsked(query: TableQuery, sorts: Record<string, string>, filters: string[]) {
  const search = useSettled(query.search.trim());
  const sort = sorts[query.sort?.key ?? ""];
  const asked: Record<string, string | number | boolean> = {};
  if (search) asked.q = search;
  for (const f of filters) {
    const v = picked(query, f);
    if (v === undefined) continue;
    if (f === "school") asked.school_id = v;
    else if (f === "active") asked.active = true;
    else asked[f] = v;
  }
  if (sort) asked.sort = query.sort!.dir === "desc" ? `-${sort}` : sort;
  return asked;
}

const KEY = ["platform", "overview"] as const;

/** One of the Academic Structure tabs. */
export function usePlatformAcademic<K extends AcademicKind>(kind: K, query: TableQuery) {
  const asked = useAsked(query, ACADEMIC_SORTS[kind], kind === "sessions" ? ["school", "status"] : ["school", "active"]);
  return useQuery({
    queryKey: [...KEY, "academic", kind, JSON.stringify(asked), query.page],
    queryFn: ({ signal }) => unwrap(api.GET(`/v1/platform/academic/${kind}` as "/v1/platform/academic/sessions", { params: { query: { ...asked, page: query.page + 1, per_page: OVERVIEW_PAGE } as never }, signal })),
    placeholderData: keepPreviousData,
    retry: retryUnlessRefused,
    enabled: usesApi("schools"),
  }) as unknown as ReturnType<typeof useQuery<{ data: K extends "sessions" ? SessionRow[] : K extends "programmes" ? ProgrammeRow[] : K extends "classes" ? ClassRow[] : SubjectRow[]; meta: { total: number } }>>;
}

export function usePlatformAssessments(query: TableQuery) {
  const asked = useAsked(query, ASSESSMENT_SORTS, ["school", "type", "status"]);
  return useQuery({
    queryKey: [...KEY, "assessments", JSON.stringify(asked), query.page],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/platform/assessments", { params: { query: { ...asked, page: query.page + 1, per_page: OVERVIEW_PAGE } as never }, signal })),
    placeholderData: keepPreviousData,
    retry: retryUnlessRefused,
    enabled: usesApi("schools"),
  });
}

export function usePlatformResults(query: TableQuery) {
  const asked = useAsked(query, RESULT_SORTS, ["school"]);
  return useQuery({
    queryKey: [...KEY, "results", JSON.stringify(asked), query.page],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/platform/assessments/results", { params: { query: { ...asked, page: query.page + 1, per_page: OVERVIEW_PAGE } as never }, signal })),
    placeholderData: keepPreviousData,
    retry: retryUnlessRefused,
    enabled: usesApi("schools"),
  });
}

export function usePlatformReport(wanted: boolean) {
  return useQuery({
    queryKey: [...KEY, "report"],
    queryFn: async () => (await unwrap(api.GET("/v1/platform/assessments/report"))).data,
    retry: retryUnlessRefused,
    enabled: usesApi("schools") && wanted,
  });
}

export function usePlatformOutcomes(query: TableQuery) {
  const asked = useAsked(query, OUTCOME_SORTS, []);
  return useQuery({
    queryKey: [...KEY, "outcomes", JSON.stringify(asked), query.page],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/platform/learning-outcomes", { params: { query: { ...asked, page: query.page + 1, per_page: OVERVIEW_PAGE } as never }, signal })),
    placeholderData: keepPreviousData,
    retry: retryUnlessRefused,
    enabled: usesApi("schools"),
  });
}

export function usePlatformSchoolOutcomes(schoolId: ID | null) {
  return useQuery({
    queryKey: [...KEY, "outcomes", "school", schoolId],
    queryFn: () => unwrap(api.GET("/v1/platform/learning-outcomes/{school}", { params: { path: { school: schoolId! } } })),
    retry: retryUnlessRefused,
    enabled: usesApi("schools") && !!schoolId,
  });
}

export function usePlatformTeacherOutcomes(schoolId: ID | null, teacherId: ID | null) {
  return useQuery({
    queryKey: [...KEY, "outcomes", "teacher", schoolId, teacherId],
    queryFn: async () => (await unwrap(api.GET("/v1/platform/learning-outcomes/{schoolId}/teachers/{teacherId}", { params: { path: { schoolId: schoolId!, teacherId: teacherId! } } }))).data,
    retry: retryUnlessRefused,
    enabled: usesApi("schools") && !!schoolId && !!teacherId,
  });
}
