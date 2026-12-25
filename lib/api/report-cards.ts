"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

/**
 * Report cards on the server (spec section 38.3): the classes and courses a
 * person prepares them for, a class's sheet, a subject teacher's comments,
 * one card as printed, a student's own, and the school's settings.
 */

type Data<P extends keyof paths, M extends "get" | "put" | "post"> = paths[P][M] extends { responses: { 200: { content: { "application/json": { data: infer D } } } } } ? D : never;

export type ReportCardOverview = Data<"/v1/report-cards", "get">;
export type ReportCardSheet = Data<"/v1/report-cards/classes/{class}", "get">;
export type ReportCardSheetRow = ReportCardSheet["students"][number];
export type ReportCardCourse = Data<"/v1/report-cards/courses/{course}", "get">;
export type ReportCardView = Data<"/v1/report-cards/{reportCard}", "get">;
export type MyReportCard = Data<"/v1/me/report-cards", "get">[number];
export type ReportCardSettings = Data<"/v1/report-card-settings", "get">;

export type ReportCardEntries = {
  conduct?: string | null;
  attitude?: string | null;
  interest?: string | null;
  class_teacher_remark?: string | null;
  head_remark?: string | null;
  days_present?: number | null;
  days_open?: number | null;
};

const on = (schoolId: ID | null, sessionId: ID | null) => usesApi("school") && !!schoolId && !!sessionId;
const key = (schoolId: ID | null, sessionId: ID | null, ...rest: string[]) => [...schoolKey(schoolId, "report-cards", sessionId), ...rest];

export function useReportCardOverview(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: key(schoolId, sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/report-cards", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

export function useReportCardSheet(schoolId: ID | null, sessionId: ID | null, classId: ID) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key(schoolId, sessionId, "class", classId),
    queryFn: async () => (await unwrap(api.GET("/v1/report-cards/classes/{class}", { params: { path: { class: classId } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
  const headers = () => scope(schoolId!, sessionId);
  // Saving one thing can change what is missing, the counts on the overview and a card.
  const done = () => client.invalidateQueries({ queryKey: key(schoolId, sessionId) });
  return {
    query,
    saveEntries: async (studentId: ID, body: ReportCardEntries) => {
      await unwrap(api.PUT("/v1/report-cards/classes/{class}/students/{student}", { params: { path: { class: classId, student: studentId } }, headers: headers(), body }));
      await done();
    },
    saveNextTerm: async (date: string | null) => {
      const r = (await unwrap(api.PUT("/v1/report-cards/classes/{class}/next-term", { params: { path: { class: classId } }, headers: headers(), body: { date } }))).data;
      await done();
      return r.cards;
    },
    publish: async (studentIds: ID[] | null) => {
      const r = (await unwrap(api.POST("/v1/report-cards/classes/{class}/publish", { params: { path: { class: classId } }, headers: headers(), body: studentIds ? { student_ids: studentIds } : {} }))).data;
      await done();
      return r.published;
    },
  };
}

export function useReportCardCourse(schoolId: ID | null, sessionId: ID | null, courseId: ID) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key(schoolId, sessionId, "course", courseId),
    queryFn: async () => (await unwrap(api.GET("/v1/report-cards/courses/{course}", { params: { path: { course: courseId } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
  return {
    query,
    save: async (comments: { student_id: ID; comment: string | null }[]) => {
      const r = (await unwrap(api.PUT("/v1/report-cards/courses/{course}", { params: { path: { course: courseId } }, headers: scope(schoolId!, sessionId), body: { comments } }))).data;
      await client.invalidateQueries({ queryKey: key(schoolId, sessionId) });
      return r.saved;
    },
  };
}

/** One card as printed. The school's workspace is enough: a card names its own session. */
export function useReportCard(schoolId: ID | null, cardId: ID | null) {
  const client = useQueryClient();
  const k = [...schoolKey(schoolId, "report-card"), cardId];
  const query = useQuery({
    queryKey: k,
    queryFn: async () => (await unwrap(api.GET("/v1/report-cards/{reportCard}", { params: { path: { reportCard: cardId! } }, headers: scope(schoolId!) }))).data,
    enabled: usesApi("school") && !!schoolId && !!cardId,
    retry: retryUnlessRefused,
  });
  return {
    query,
    withdraw: async (reason: string) => {
      await unwrap(api.POST("/v1/report-cards/{reportCard}/withdraw", { params: { path: { reportCard: cardId! } }, headers: scope(schoolId!), body: { reason } }));
      await Promise.all([client.invalidateQueries({ queryKey: k }), client.invalidateQueries({ queryKey: schoolKey(schoolId, "report-cards") })]);
    },
  };
}

/** Several cards at once, for printing a class's. */
export function useReportCards(schoolId: ID | null, cardIds: ID[]) {
  return useQuery({
    queryKey: [...schoolKey(schoolId, "report-card"), "many", ...cardIds],
    queryFn: async () => Promise.all(cardIds.map(async (id) => (await unwrap(api.GET("/v1/report-cards/{reportCard}", { params: { path: { reportCard: id } }, headers: scope(schoolId!) }))).data)),
    enabled: usesApi("school") && !!schoolId && cardIds.length > 0,
    retry: retryUnlessRefused,
  });
}

/** The signed-in student's published cards, newest first. */
export function useMyReportCards(schoolId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "my-report-cards"),
    queryFn: async () => (await unwrap(api.GET("/v1/me/report-cards", { headers: scope(schoolId!) }))).data,
    enabled: usesApi("school") && !!schoolId,
    retry: retryUnlessRefused,
  });
}

export function useReportCardSettings(schoolId: ID | null, enabled = true) {
  const client = useQueryClient();
  const k = schoolKey(schoolId, "report-card-settings");
  const query = useQuery({
    queryKey: k,
    queryFn: async () => (await unwrap(api.GET("/v1/report-card-settings", { headers: scope(schoolId!) }))).data,
    enabled: usesApi("school") && !!schoolId && enabled,
    retry: retryUnlessRefused,
  });
  return {
    query,
    save: async (body: Partial<ReportCardSettings>) => {
      const data = (await unwrap(api.PUT("/v1/report-card-settings", { headers: scope(schoolId!), body }))).data;
      client.setQueryData(k, data);
      await client.invalidateQueries({ queryKey: schoolKey(schoolId, "report-cards") });
      return data;
    },
  };
}

/** What a sheet's "missing" codes mean, in words. */
export function missingLabel(code: string, vacation = false): string {
  if (code.startsWith("comments:")) {
    const n = Number(code.slice(9));
    return n === 1 ? "1 subject comment" : `${n} subject comments`;
  }
  if (code === "class_teacher_remark") return "Class teacher's remark";
  if (code === "attendance") return "Attendance";
  if (code === "head_remark") return vacation ? "Coordinator's remark" : "Head's remark";
  return code;
}
