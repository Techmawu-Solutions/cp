"use client";

import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

export type WardWork = "todo" | "overdue" | "submitted" | "graded" | "missed";
export type WardAttendance = "present" | "late" | "left_early" | "absent" | "excused";

export type WardReport = {
  session_label: string;
  class_name: string | null;
  last_active_at: string | null;
  subjects: { course_id: string; subject_name: string; teacher_name: string | null; total: number; completed: number; percent: number }[];
  progress: number;
  work: WardWorkRow[];
  due: WardWorkRow[];
  overdue: WardWorkRow[];
  graded: WardWorkRow[];
  average: number | null;
  attendance: { live_id: string; title: string; subject_name: string | null; scheduled_at: string; status: WardAttendance; minutes: number }[];
  attendance_rate: number | null;
  upcoming_live: { id: string; title: string; scheduled_at: string }[];
  activity: { at: string; kind: "lesson" | "submission" | "live"; title: string; subject_name: string | null }[];
};

export type WardWorkRow = {
  assessment_id: string;
  title: string;
  subject_name: string | null;
  due_at: string;
  total_marks: number;
  state: WardWork;
  score: number | null;
  feedback: string | null;
  submitted_at: string | null;
  percent: number | null;
};

export type Ward = {
  link_id: string;
  relationship: "mother" | "father" | "guardian" | "other";
  student: { id: string; name: string; first_name: string; last_name: string };
  school: { id: string; name: string };
  report: WardReport;
};

export function useServerWards(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "parent-wards", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/parent/wards", { headers: scope(schoolId!, sessionId) }))).data as Ward[],
    enabled: !!schoolId,
    retry: retryUnlessRefused,
  });
}

export function useServerWard(schoolId: ID | null, sessionId: ID | null, studentId: string | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "parent-ward", sessionId, studentId),
    queryFn: async () => (await unwrap(api.GET("/v1/parent/wards/{student}", { params: { path: { student: studentId! } }, headers: scope(schoolId!, sessionId) }))).data as Ward,
    enabled: !!schoolId && !!studentId,
    retry: retryUnlessRefused,
  });
}
