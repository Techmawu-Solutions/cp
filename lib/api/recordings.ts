"use client";

import { useQuery } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { useScope } from "@/lib/session";
import type { ID } from "@/lib/types";

/**
 * Live class recordings and accountability reports on the server (spec
 * sections 34 and 40, cpback Phase 6c). A recording plays from a short-lived
 * signed address that `open` asks for; each open counts one view.
 */

export type RecordingRow = paths["/v1/recordings"]["get"]["responses"][200]["content"]["application/json"]["data"][number];
export type RecordingAddress = paths["/v1/recordings/{recording}/open"]["post"]["responses"][200]["content"]["application/json"]["data"];
export type TeacherDelivery = paths["/v1/live-reports/teachers"]["get"]["responses"][200]["content"]["application/json"];
export type StudentAttendance = paths["/v1/live-reports/students"]["get"]["responses"][200]["content"]["application/json"];
export type ClassReport = paths["/v1/live-classes/{live}/report"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type ReportPeriod = "week" | "month" | "term" | "year";

const key = (schoolId: ID | null) => schoolKey(schoolId, "recordings");
const reportKey = (schoolId: ID | null) => schoolKey(schoolId, "live-reports");

/** The session's recordings the reader may watch; `courseId` narrows it to one course. */
export function useRecordings(courseId?: ID, enabled = true) {
  const { schoolId, sessionId } = useScope();
  const query = useQuery({
    queryKey: [...key(schoolId), "list", sessionId, courseId ?? null],
    queryFn: async () => unwrap(api.GET("/v1/recordings", { headers: scope(schoolId!, sessionId), params: { query: courseId ? { course_id: courseId } : {} } })),
    enabled: enabled && usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  return { query, rows: query.data?.data ?? [], meta: query.data?.meta };
}

export function useRecording(id: ID) {
  const { schoolId } = useScope();
  const query = useQuery({
    queryKey: [...key(schoolId), "one", id],
    queryFn: async () => (await unwrap(api.GET("/v1/recordings/{recording}", { headers: scope(schoolId!), params: { path: { recording: id } } }))).data,
    enabled: usesApi("school") && !!schoolId,
    refetchInterval: (q) => (q.state.data?.status === "processing" ? 30_000 : false),
    retry: retryUnlessRefused,
  });
  return { query, recording: query.data };
}

/** Addresses to play (and, if allowed, download) a recording from. Counts a view. */
export async function openRecording(schoolId: ID, id: ID): Promise<RecordingAddress> {
  return (await unwrap(api.POST("/v1/recordings/{recording}/open", { headers: scope(schoolId), params: { path: { recording: id } } }))).data;
}

/** Each teacher's delivery in the period (school staff: everyone; a teacher: themselves). */
export function useTeacherDelivery(period: ReportPeriod, enabled = true) {
  const { schoolId, sessionId } = useScope();
  const query = useQuery({
    queryKey: [...reportKey(schoolId), "teachers", sessionId, period],
    queryFn: async () => unwrap(api.GET("/v1/live-reports/teachers", { headers: scope(schoolId!, sessionId), params: { query: { period } } })),
    enabled: enabled && usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  return { query, rows: query.data?.data ?? [], meta: query.data?.meta };
}

/** Each student's live class attendance in the period; a student gets only their own row. */
export function useStudentAttendance(period: ReportPeriod, classId?: ID) {
  const { schoolId, sessionId } = useScope();
  const query = useQuery({
    queryKey: [...reportKey(schoolId), "students", sessionId, period, classId ?? null],
    queryFn: async () => unwrap(api.GET("/v1/live-reports/students", { headers: scope(schoolId!, sessionId), params: { query: classId ? { period, class_id: classId } : { period } } })),
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    retry: retryUnlessRefused,
  });
  return { query, rows: query.data?.data ?? [], meta: query.data?.meta };
}

/** One class's report: times, parts, breaks and each student's time in the room. */
export function useClassReport(id: ID) {
  const { schoolId } = useScope();
  const query = useQuery({
    queryKey: [...reportKey(schoolId), "class", id],
    queryFn: async () => (await unwrap(api.GET("/v1/live-classes/{live}/report", { headers: scope(schoolId!), params: { path: { live: id } } }))).data,
    enabled: usesApi("school") && !!schoolId,
    retry: retryUnlessRefused,
  });
  return { query, report: query.data };
}
