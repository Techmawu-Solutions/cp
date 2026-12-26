"use client";

import { useQuery } from "@tanstack/react-query";
import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { CatalogueRequest, ID, Programme, SchoolClass, Student, Subject, Teacher } from "@/lib/types";

/**
 * A school's academic records on the server (cp spec sections 17 to 22):
 * the server's shapes, and how they become cp's own types.
 */

export type ApiProgramme = components["schemas"]["ProgrammeResource"];
export type ApiSubject = components["schemas"]["SubjectResource"];
export type ApiClass = components["schemas"]["ClassResource"];
export type ApiTeacher = components["schemas"]["TeacherResource"];
export type ApiStudent = components["schemas"]["StudentResource"];
export type ApiCatalogueRequest = components["schemas"]["CatalogueRequestResource"];

interface In {
  schoolId: ID;
  sessionId: ID;
}

export const toProgramme = (at: In, p: ApiProgramme): Programme => ({ id: p.id, ...at, catalogueId: p.catalogue_id ?? undefined, name: p.name, code: p.code, description: p.description ?? "", status: p.status });

export const toSubject = (at: In, s: ApiSubject): Subject => ({ id: s.id, ...at, catalogueId: s.catalogue_id ?? undefined, programmeId: s.programme?.id, name: s.name, code: s.code, description: s.description ?? "", color: s.color, thumbnailUrl: s.thumbnail_url ?? undefined });

export const toClass = (at: In, c: ApiClass): SchoolClass => ({ id: c.id, ...at, programmeId: c.programme.id, programmeIds: c.programme_ids, name: c.name, level: c.level, classTeacherId: c.class_teacher?.id, capacity: c.capacity, status: c.status, thumbnailUrl: c.thumbnail_url ?? undefined });

export const toTeacher = (schoolId: ID, t: ApiTeacher): Teacher => ({
  id: t.id,
  userId: t.user_id,
  schoolId,
  staffNumber: t.staff_number,
  title: t.title,
  firstName: t.first_name,
  middleName: t.middle_name ?? undefined,
  lastName: t.last_name,
  gender: t.gender,
  specialization: t.specialization ?? "",
  phone: t.phone ?? "",
  status: t.status,
  canDownloadRecordings: t.can_download_recordings,
});

export const toStudent = (schoolId: ID, s: ApiStudent): Student => ({
  id: s.id,
  userId: s.user_id,
  schoolId,
  studentNumber: s.student_number,
  // Shown under the student's name, so it falls back on the platform username (spec section 10.1).
  schoolUsername: s.school_username ?? s.username,
  firstName: s.first_name,
  middleName: s.middle_name ?? undefined,
  lastName: s.last_name,
  gender: s.gender,
  dateOfBirth: s.private?.date_of_birth ?? "",
  guardianName: s.private?.guardian_name ?? "",
  guardianPhone: s.private?.guardian_phone ?? "",
  schoolSystemId: s.private?.school_system_id ?? undefined,
  jhsIndexNumber: s.private?.jhs_index_number ?? undefined,
  admissionYear: s.private?.admission_year ?? undefined,
  indexNumber: s.private?.index_number ?? undefined,
  status: s.status,
  graduatedOn: s.private?.graduated_on ?? undefined,
  cohortLabel: s.private?.cohort_label ?? undefined,
  alumniAccessUntil: s.private?.alumni_access_until ?? undefined,
  transferredOn: s.transferred_on ?? undefined,
  transferOutId: s.transfer_out?.id,
  transferInId: s.transfer_in?.id,
  createdAt: "",
});

export const toCatalogueRequest = (r: ApiCatalogueRequest): CatalogueRequest => ({
  id: r.id,
  kind: r.kind,
  name: r.name,
  code: r.code,
  description: r.description ?? "",
  reason: r.reason ?? "",
  schoolId: r.school.id,
  requestedBy: r.requested_by,
  status: r.status,
  createdAt: r.created_at ?? "",
  resolvedAt: r.resolved_at ?? undefined,
  note: r.note ?? undefined,
});

// ------------------------------------------------------------------ reads, each for one school and session

const on = (schoolId: ID | null, sessionId: ID | null) => usesApi("school") && !!schoolId && !!sessionId;

export function useApiProgrammes(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "programmes", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/programmes", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

export function useApiSubjects(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "subjects", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/subjects", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

export function useApiClasses(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "classes", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/classes", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

/** One class with its subjects and teachers. */
export function useApiClass(schoolId: ID | null, sessionId: ID | null, id: ID) {
  return useQuery({
    queryKey: schoolKey(schoolId, "classes", sessionId, id),
    queryFn: async () => (await unwrap(api.GET("/v1/classes/{class}", { params: { path: { class: id } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

export function useApiTeachers(schoolId: ID | null, sessionId: ID | null) {
  return useQuery({
    queryKey: schoolKey(schoolId, "teachers", sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/teachers", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId,
    retry: retryUnlessRefused,
  });
}

/** Everyone in one class, whatever their status. */
export function useApiClassStudents(schoolId: ID | null, sessionId: ID | null, classId: ID) {
  return useQuery({
    queryKey: schoolKey(schoolId, "students", sessionId, "class", classId),
    queryFn: async () => {
      const rows: ApiStudent[] = [];
      for (let page = 1, last = 1; page <= last; page++) {
        const res = await unwrap(api.GET("/v1/students", { params: { query: { class_id: classId, per_page: 100, page } }, headers: scope(schoolId!, sessionId) }));
        rows.push(...res.data);
        last = res.meta.last_page;
      }
      return rows;
    },
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

/** The platform catalogue for the school's country, and the school's own requests. */
export function useApiCatalogue(schoolId: ID) {
  return useQuery({
    queryKey: schoolKey(schoolId, "catalogue"),
    queryFn: async () => (await unwrap(api.GET("/v1/catalogue", { headers: scope(schoolId) }))).data,
    enabled: usesApi("school"),
    staleTime: 5 * 60_000,
    retry: retryUnlessRefused,
  });
}

export function useApiCatalogueRequests(schoolId: ID) {
  return useQuery({
    queryKey: schoolKey(schoolId, "catalogue-requests"),
    queryFn: async () => (await unwrap(api.GET("/v1/catalogue-requests", { headers: scope(schoolId) }))).data,
    enabled: usesApi("school"),
    retry: retryUnlessRefused,
  });
}
