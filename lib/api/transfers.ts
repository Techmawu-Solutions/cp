"use client";

import { api, unwrap } from "@/lib/api/client";
import { scope } from "@/lib/api/workspace";
import type { ID, TranscriptSession } from "@/lib/types";

/** Transfers between schools on the server (cp spec section 22.6). */

export interface ApiTransfer {
  id: ID;
  from_school_id: ID;
  from_school_name: string;
  from_student_id: ID;
  to_school_id: ID | null;
  to_school_name: string;
  to_student_id: ID | null;
  transferred_on: string;
  reason: string | null;
  last_class_name: string | null;
  status: "pending" | "accepted" | "cancelled";
  code_expires_at: string;
  code_state: "open" | "expired" | "locked" | "accepted" | "cancelled" | "pending";
  attempts: number;
  accepted_at: string | null;
  transcript: { session: string; class_name: string; live_attendance: number | null; subjects: { name: string; percent: number | null; grade: string | null }[] }[] | null;
}

export interface TransferSchool {
  id: ID;
  name: string;
  district: string | null;
}

export const asApiTransfer = (row: unknown): ApiTransfer => row as ApiTransfer;

export const transcriptOf = (rows: ApiTransfer["transcript"]): TranscriptSession[] =>
  (rows ?? []).map((s) => ({
    session: s.session,
    className: s.class_name,
    liveAttendance: s.live_attendance,
    subjects: s.subjects.map((x) => ({ name: x.name, percent: x.percent, grade: x.grade ?? undefined })),
  }));

export async function listTransferSchools(schoolId: ID): Promise<TransferSchool[]> {
  return unwrap(api.GET("/v1/transfers/schools", { headers: scope(schoolId) })).then((r) => r.data);
}

export async function transferOut(schoolId: ID, sessionId: ID | null, studentId: ID, body: { transferred_on: string; to_school_id?: ID; to_school_name?: string; reason?: string; include_transcript: boolean }) {
  return unwrap(api.POST("/v1/students/{student}/transfers", { params: { path: { student: studentId } }, headers: scope(schoolId, sessionId), body }));
}

export async function reissueTransferCode(schoolId: ID, transferId: ID) {
  return unwrap(api.POST("/v1/transfers/{transfer}/reissue-code", { params: { path: { transfer: transferId } }, headers: scope(schoolId) }));
}

export async function cancelTransfer(schoolId: ID, sessionId: ID | null, transferId: ID) {
  return unwrap(api.POST("/v1/transfers/{transfer}/cancel", { params: { path: { transfer: transferId } }, headers: scope(schoolId, sessionId) }));
}

export async function findTransfer(schoolId: ID, code: string, dateOfBirth: string) {
  return unwrap(api.POST("/v1/transfers/find", { headers: scope(schoolId), body: { code, date_of_birth: dateOfBirth } }));
}

export async function admitTransfer(schoolId: ID, sessionId: ID | null, transferId: ID, classId: ID, startDate: string) {
  return unwrap(api.POST("/v1/transfers/{transfer}/admit", { params: { path: { transfer: transferId } }, headers: scope(schoolId, sessionId), body: { class_id: classId, start_date: startDate } }));
}
