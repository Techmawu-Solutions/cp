"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { useScope } from "@/lib/session";
import type { ID } from "@/lib/types";

/**
 * The remaining working-version pages on the server: setup, subject
 * enrolment, physical attendance, a teacher's students, a student's class,
 * and live classes across every school.
 */

type Paths = paths;
export type SetupGuide = Paths["/v1/workspace/setup"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type EnrolmentBoard = Paths["/v1/classes/{class}/enrolments"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type AttendanceRegister = Paths["/v1/attendance"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type AttendanceSummary = Paths["/v1/attendance/summary"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type LiveAttendanceList = Paths["/v1/attendance/live"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type TeachingStudents = Paths["/v1/me/teaching-students"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type StudentClass = Paths["/v1/me/class"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type PlatformLiveRow = Paths["/v1/platform/live"]["get"]["responses"][200]["content"]["application/json"]["data"][number];
export type PlatformRecordingRow = Paths["/v1/platform/recordings"]["get"]["responses"][200]["content"]["application/json"]["data"][number];
export type PlatformAttendanceRow = Paths["/v1/platform/attendance"]["get"]["responses"][200]["content"]["application/json"]["data"][number];
export type PlatformTeacherReport = Paths["/v1/platform/live-reports/teachers"]["get"]["responses"][200]["content"]["application/json"];
export type PlatformStudentReport = Paths["/v1/platform/live-reports/students"]["get"]["responses"][200]["content"]["application/json"];
export type AttendanceStatus = "present" | "late" | "absent" | "excused";

const on = (schoolId: ID | null, sessionId: ID | null) => usesApi("school") && !!schoolId && !!sessionId;

export function useSetupGuide(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "setup", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/workspace/setup", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

export function useEnrolmentBoard(schoolId: ID | null, sessionId: ID | null, classId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "enrolments", sessionId, classId),
    queryFn: async () => (await unwrap(api.GET("/v1/classes/{class}/enrolments", { params: { path: { class: classId! } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId) && !!classId,
    retry: retryUnlessRefused,
  });
}

export async function registerSubjects(schoolId: ID, sessionId: ID, classId: ID, studentIds: ID[], subjectIds: ID[]) {
  return (await unwrap(api.POST("/v1/classes/{class}/registrations", { params: { path: { class: classId } }, headers: scope(schoolId, sessionId), body: { student_ids: studentIds, subject_ids: subjectIds } }))).data.added;
}

export async function unregisterSubjects(schoolId: ID, sessionId: ID, classId: ID, studentIds: ID[], subjectIds: ID[]) {
  return (await unwrap(api.POST("/v1/classes/{class}/registrations/remove", { params: { path: { class: classId } }, headers: scope(schoolId, sessionId), body: { student_ids: studentIds, subject_ids: subjectIds } }))).data.removed;
}

export function useAttendanceRegister(schoolId: ID | null, sessionId: ID | null, classId: ID | null, date: string) {
  return useQuery({
    queryKey: schoolKey(schoolId, "attendance", sessionId, classId, date),
    queryFn: async () => (await unwrap(api.GET("/v1/attendance", { headers: scope(schoolId!, sessionId), params: { query: { class_id: classId!, date } } }))).data,
    enabled: on(schoolId, sessionId) && !!classId && !!date,
    retry: retryUnlessRefused,
  });
}

export function useAttendanceSummary(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "attendance-summary", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/attendance/summary", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

export function useLiveAttendanceList(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "attendance-live", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/attendance/live", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

export async function saveAttendance(schoolId: ID, sessionId: ID, classId: ID, date: string, marks: { student_id: ID; status: AttendanceStatus }[]) {
  return (await unwrap(api.PUT("/v1/attendance", { headers: scope(schoolId, sessionId), body: { class_id: classId, date, marks } }))).data.saved;
}

export function useTeachingStudents(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "teaching-students", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/me/teaching-students", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

export function useStudentClass(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "my-class", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/me/class", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

export function usePlatformLive(q: { school_id?: string; status?: "scheduled" | "live" | "ended" | "cancelled"; q?: string; page?: number }) {
  return useQuery({
    queryKey: ["platform", "live", q],
    queryFn: async () => unwrap(api.GET("/v1/platform/live", { params: { query: { per_page: 50, ...q } } })),
    enabled: usesApi("schools"),
    retry: retryUnlessRefused,
  });
}

export function usePlatformRecordings(q: { school_id?: string; q?: string; page?: number }) {
  return useQuery({
    queryKey: ["platform", "recordings", q],
    queryFn: async () => unwrap(api.GET("/v1/platform/recordings", { params: { query: { per_page: 50, ...q } } })),
    enabled: usesApi("schools"),
    retry: retryUnlessRefused,
  });
}

export function usePlatformAttendance(q: { school_id?: string; q?: string; page?: number }) {
  return useQuery({
    queryKey: ["platform", "attendance", q],
    queryFn: async () => unwrap(api.GET("/v1/platform/attendance", { params: { query: { per_page: 50, ...q } } })),
    enabled: usesApi("schools"),
    retry: retryUnlessRefused,
  });
}

export function usePlatformTeacherReports(period: "week" | "month" | "term" | "year") {
  return useQuery({
    queryKey: ["platform", "live-reports", "teachers", period],
    queryFn: async () => unwrap(api.GET("/v1/platform/live-reports/teachers", { params: { query: { period } } })),
    enabled: usesApi("schools"),
    retry: retryUnlessRefused,
  });
}

export function usePlatformStudentReports(period: "week" | "month" | "term" | "year") {
  return useQuery({
    queryKey: ["platform", "live-reports", "students", period],
    queryFn: async () => unwrap(api.GET("/v1/platform/live-reports/students", { params: { query: { period } } })),
    enabled: usesApi("schools"),
    retry: retryUnlessRefused,
  });
}

export function useRefreshSchool() {
  const { schoolId } = useScope();
  const client = useQueryClient();
  return () => (schoolId ? refreshSchool(client, schoolId) : Promise.resolve());
}
