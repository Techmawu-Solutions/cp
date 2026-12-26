"use client";

import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { components } from "@/lib/api/schema";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { passingProblem } from "@/lib/api/import-wait";
import { usesApi } from "@/lib/api/mode";
import { COUNTRIES } from "@/lib/data/geography";
import type { AcademicSession, AcademicYear, ID, School, SchoolType } from "@/lib/types";

/**
 * The school being worked in, on the server (cpback BACKEND_PLAN.md section
 * 6.1): every request names it in `X-Workspace`, and the academic session
 * picked on the Academic Sessions page in `X-Academic-Session`. Everything a
 * school's pages read is cached under ["school", its id, …], so a change can
 * refresh the lot.
 */

export type ApiWorkspace = components["schemas"]["WorkspaceResource"];
export type ApiSession = components["schemas"]["AcademicSessionResource"];
export type ApiYear = components["schemas"]["AcademicYearResource"];

export function scope(schoolId: ID, sessionId?: ID | null): Record<string, string> {
  return { "X-Workspace": schoolId, ...(sessionId ? { "X-Academic-Session": sessionId } : {}) };
}

export const schoolKey = (schoolId: ID | null, ...rest: (string | null)[]) => ["school", schoolId, ...rest] as const;

/** Reads the school's pages again after a change. */
export const refreshSchool = (client: QueryClient, schoolId: ID) => client.invalidateQueries({ queryKey: schoolKey(schoolId) });

/** Nothing is gained by asking again when the server has refused. */
export const retryUnlessRefused = (count: number, e: Error) => !(e instanceof ApiError && e.status > 0 && e.status < 500) && count < 2;

export function toWorkspaceSchool(w: ApiWorkspace): School {
  return {
    id: w.id,
    kind: w.kind,
    name: w.name,
    shortName: w.short_name,
    categories: w.categories as SchoolType[],
    ownership: "public",
    countryId: COUNTRIES.find((c) => c.code === w.country.code)?.id ?? w.country.code.toLowerCase(),
    // The official details aren't part of the workspace: the school's profile page asks for them itself. The contact details are, for the letterhead.
    regionId: "",
    districtId: "",
    waecCode: "",
    emisCode: "",
    address: w.letterhead.address ?? "",
    phone: w.letterhead.phone ?? "",
    email: w.letterhead.email ?? "",
    website: w.letterhead.website ?? undefined,
    examNumberName: w.exam_number_name ?? undefined,
    logoColor: w.branding.logo_color,
    logoUrl: w.branding.logo_url ?? undefined,
    branding: { primary: w.branding.primary ?? undefined, sidebar: w.branding.sidebar ?? undefined },
    status: w.status,
    dateOnboarded: "",
    sessionStructure: w.session_structure,
    parentAccess: w.parent_access,
    aiTutor: w.ai_tutor,
    progressionModel: w.progression_model,
    levels: w.levels,
    stats: { students: 0, teachers: 0, activeStudents: 0, activeTeachers: 0, liveClasses: 0, assignments: 0, quizzes: 0, engagement: 0 },
  };
}

export const toSession = (schoolId: ID, s: ApiSession): AcademicSession => ({
  id: s.id,
  schoolId,
  academicYearId: s.academic_year_id,
  type: s.type,
  name: s.name,
  startDate: s.start_date,
  endDate: s.end_date,
  status: s.status,
});

export const toYear = (schoolId: ID, y: Pick<ApiYear, "id" | "name" | "start_date" | "end_date">): AcademicYear => ({ id: y.id, schoolId, name: y.name, startDate: y.start_date, endDate: y.end_date });

/** The years and sessions a screen offers. People who can't open the Academic Sessions page get the active session alone. */
export function sessionsOf(schoolId: ID, years: ApiYear[] | undefined, active: ApiSession | null | undefined): { sessions: AcademicSession[]; years: AcademicYear[] } {
  if (years)
    return {
      sessions: years.flatMap((y) => y.sessions.map((s) => toSession(schoolId, s))).sort((a, b) => b.startDate.localeCompare(a.startDate)),
      years: years.map((y) => toYear(schoolId, y)).sort((a, b) => b.name.localeCompare(a.name)),
    };
  if (!active) return { sessions: [], years: [] };
  return { sessions: [toSession(schoolId, active)], years: [toYear(schoolId, { id: active.academic_year_id, name: active.year_name, start_date: active.start_date, end_date: active.end_date })] };
}

export function useApiWorkspace(schoolId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "workspace"),
    queryFn: async () => (await unwrap(api.GET("/v1/workspace", { headers: scope(schoolId!) }))).data,
    enabled: usesApi("school") && !!schoolId,
    staleTime: 60_000,
    retry: retryUnlessRefused,
  });
}

/** Years with their sessions and how much each holds; only for people who may open the Academic Sessions page. */
export function useApiYears(schoolId: ID | null, allowed: boolean) {
  return useQuery({
    queryKey: schoolKey(schoolId, "years"),
    queryFn: async () => (await unwrap(api.GET("/v1/academic-years", { headers: scope(schoolId!) }))).data,
    enabled: usesApi("school") && !!schoolId && allowed,
    staleTime: 60_000,
    retry: retryUnlessRefused,
  });
}

export interface TaskState {
  id: string;
  kind: string;
  status: "queued" | "running" | "done" | "failed";
  done: number;
  total: number;
  result: Record<string, number>;
  error: string | null;
}

/** How long to watch the work, and how long it may wait its turn before we stop watching. */
const TASK_WAIT_MS = 15 * 60_000;
const QUEUE_WAIT_MS = 60_000;

/** How many times in a row the server may fail to answer before we stop watching. */
const MISSES = 5;

/**
 * Waits for background work (an import, a copied structure) and answers with
 * its result. `onProgress` hears how far it is and how long it has waited.
 * The time allowed for the work itself starts when it leaves the queue.
 */
export async function followTask(schoolId: ID, taskId: string, onProgress?: (t: TaskState, waitedMs: number) => void, queueWaitMs = QUEUE_WAIT_MS): Promise<Record<string, number>> {
  const asked = Date.now();
  let began: number | null = null;
  let missed = 0;
  for (let wait = 500; ; ) {
    let task: TaskState | null = null;
    try {
      task = (await unwrap(api.GET("/v1/background-tasks/{task}", { params: { path: { task: taskId } }, headers: scope(schoolId) }))).data;
      missed = 0;
    } catch (e) {
      if (!passingProblem(e) || ++missed >= MISSES) throw e;
    }
    if (task) {
      onProgress?.(task, Date.now() - asked);
      if (task.status === "done") return task.result;
      if (task.status === "failed") throw new ApiError(409, "TASK_FAILED", task.error ?? "Something went wrong. Try again.");
      if (task.status === "running") began ??= Date.now();
    }
    if (began === null ? Date.now() - asked > queueWaitMs : Date.now() - began > TASK_WAIT_MS) throw new ApiError(408, "TASK_SLOW", "This is taking longer than usual. It carries on in the background; look again in a few minutes.");
    // A long queue is asked about less often: many schools may be waiting in it.
    wait = Math.min(wait * 1.5, began === null && Date.now() - asked > 30_000 ? 8000 : 3000);
    await new Promise((r) => setTimeout(r, wait));
  }
}
