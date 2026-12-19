"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { API_MODE, usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

/**
 * Certificates on the server (spec section 38.4) and the public check page
 * (section 38.5): the school's list, a student's own, one as printed,
 * awards, final-year certificates, withdrawing and giving again.
 */

export type CertificateRow = paths["/v1/certificates"]["get"]["responses"][200]["content"]["application/json"]["data"][number];
export type CertificateView = paths["/v1/certificates/{certificate}"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type CertificateStudent = paths["/v1/certificates/students"]["get"]["responses"][200]["content"]["application/json"]["data"][number];
export type CheckResult = paths["/v1/check/{code}"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type CertificateKind = CertificateRow["kind"];

export const CERTIFICATE_KINDS: Record<CertificateKind, string> = {
  course: "Course completion",
  final_year: "Final-year completion",
  award: "Award",
  vacation: "Vacation Classes",
};

const on = (schoolId: ID | null) => usesApi("school") && !!schoolId;
const listKey = (schoolId: ID | null) => schoolKey(schoolId, "certificates");

export function useCertificates(schoolId: ID | null) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: listKey(schoolId),
    queryFn: async () => (await unwrap(api.GET("/v1/certificates", { headers: scope(schoolId!) }))).data,
    enabled: on(schoolId),
    retry: retryUnlessRefused,
  });
  const refresh = () => client.invalidateQueries({ queryKey: listKey(schoolId) });
  return {
    query,
    award: async (body: { student_id: ID; title: string; wording: string }) => {
      const r = (await unwrap(api.POST("/v1/certificates", { headers: scope(schoolId!), body: { kind: "award", ...body } }))).data;
      await refresh();
      return r.id;
    },
    finalYear: async (studentId: ID) => {
      const r = (await unwrap(api.POST("/v1/certificates", { headers: scope(schoolId!), body: { kind: "final_year", student_id: studentId } }))).data;
      await refresh();
      return r.id;
    },
  };
}

/** Students the signed-in member of staff may give an award to, by name or student number. */
export function useCertificateStudents(schoolId: ID | null, q: string, enabled: boolean) {
  return useQuery({
    queryKey: [...listKey(schoolId), "students", q],
    queryFn: async () => (await unwrap(api.GET("/v1/certificates/students", { headers: scope(schoolId!), params: { query: { q } } }))).data,
    enabled: on(schoolId) && enabled,
    retry: retryUnlessRefused,
  });
}

export function useMyCertificates(schoolId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "my-certificates"),
    queryFn: async () => (await unwrap(api.GET("/v1/me/certificates", { headers: scope(schoolId!) }))).data,
    enabled: on(schoolId),
    retry: retryUnlessRefused,
  });
}

export function useCertificate(schoolId: ID | null, id: ID | null) {
  const client = useQueryClient();
  const k = [...listKey(schoolId), "one", id];
  const query = useQuery({
    queryKey: k,
    queryFn: async () => (await unwrap(api.GET("/v1/certificates/{certificate}", { headers: scope(schoolId!), params: { path: { certificate: id! } } }))).data,
    enabled: on(schoolId) && !!id,
    retry: retryUnlessRefused,
  });
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: listKey(schoolId) }), client.invalidateQueries({ queryKey: schoolKey(schoolId, "my-certificates") })]);
  return {
    query,
    withdraw: async (reason: string) => {
      await unwrap(api.POST("/v1/certificates/{certificate}/withdraw", { headers: scope(schoolId!), params: { path: { certificate: id! } }, body: { reason } }));
      await refresh();
    },
    reissue: async () => {
      const r = (await unwrap(api.POST("/v1/certificates/{certificate}/reissue", { headers: scope(schoolId!), params: { path: { certificate: id! } } }))).data;
      await refresh();
      return r.id;
    },
  };
}

/** The public check page's answer: no sign-in, no school. */
export function useDocumentCheck(code: string | null) {
  return useQuery({
    queryKey: ["document-check", code],
    queryFn: async () => (await unwrap(api.GET("/v1/check/{code}", { params: { path: { code: code! } } }))).data,
    enabled: API_MODE && !!code,
    retry: retryUnlessRefused,
  });
}
