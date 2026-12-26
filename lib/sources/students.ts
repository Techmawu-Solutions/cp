"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createStudents, generateSchoolUsernames, placeStudents } from "@/lib/actions";
import { needsActivation } from "@/lib/activation";
import { toStudent, useApiClasses, type ApiClass, type ApiStudent } from "@/lib/api/academic";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { followTask, refreshSchool, retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { countryOf } from "@/lib/data/geography";
import { useSchoolData } from "@/lib/queries";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import type { SlipTarget } from "@/lib/sources/slips";
import { useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import { knownPupils, nextStudentNumbers, pupilKey, studentRules, takenIndexNumbers, type StudentRules } from "@/lib/students";
import { isValidWaec, needsSchoolUsername } from "@/lib/usernames";
import type { ID, School, SchoolClass, Student } from "@/lib/types";
import type { StudentValues } from "@/components/forms/people-forms";
import type { TableQuery } from "@/components/tables/data-table";

export interface StudentRow extends Student {
  className?: string;
  /** The class's year group. */
  level?: string;
  platformUsername: string;
  /** False when the name shown is the platform username, because the school hasn't issued one. */
  hasSchoolUsername: boolean;
  subjectCount: number;
  lastActive?: string;
  /** No email and no password yet: a printed slip gets them in (spec section 10.1). */
  needsSlip: boolean;
}

/** What the student form needs to know. The server leaves the checks against other records to itself. */
export interface StudentFormInfo {
  rulesFor: (classId: string) => StudentRules;
  takenEmails: Set<string>;
  takenNumbers?: Set<string>;
  /** IDs from the school's own system already used, in lower case. */
  takenSystemIds?: Set<string>;
  takenIndexes: Map<string, string>;
  possibleMatch?: (p: { firstName: string; lastName: string; dateOfBirth: string; guardianPhone: string }) => string | undefined;
  previewNumber?: (admissionYear: number) => string;
}

export type ClassOption = SchoolClass & { studentCount: number };

/** A class from the server. */
export const classOption = (at: { schoolId: ID; sessionId: ID }, c: ApiClass): ClassOption => ({ id: c.id, ...at, programmeId: c.programme.id, name: c.name, level: c.level, capacity: c.capacity, status: c.status, studentCount: c.counts.students });

/** The IDs from the school's own system in use, in lower case. */
export const systemIds = (students: Pick<Student, "schoolSystemId">[]) => new Set(students.flatMap((s) => (s.schoolSystemId ? [s.schoolSystemId.toLowerCase()] : [])));

/** The Students page (spec section 22). */
export interface StudentsSource {
  state: LoadState;
  rows: StudentRow[];
  /** Set when the rows are one page of many: how many there are in all, and the columns the server sorts by. */
  remote?: { total: number; sortable: string[] };
  pageSize?: number;
  /** New students not in a class yet. */
  unplaced: number;
  /** Everyone who still needs a sign-in slip. */
  waiting: { count: number; target: SlipTarget };
  classes: ClassOption[];
  form: StudentFormInfo;
  /** Answers with the new student's id, or with the question the server asks when someone with the same details is registered. */
  create: (v: StudentValues, differentPerson?: boolean) => Promise<{ id: ID } | { ask: string }>;
  assign: (ids: ID[], classId: ID, registerSubjects: boolean) => unknown;
  /** Everyone, for a spreadsheet. The export is in the school's audit log. */
  exportRows: () => Promise<StudentRow[]>;
  onExported: (format: string) => void;
}

export const useStudentsSource: (query: TableQuery) => StudentsSource = usesApi("school") ? useApiSource : useDemoSource;

function useDemoSource(): StudentsSource {
  const d = useSchoolData();
  const users = useStore((s) => s.users);
  const allStudents = useStore((s) => s.students);
  const schools = useStore((s) => s.schools);
  const passwords = useStore((s) => s.passwords);
  const userOf = new Map(users.map((u) => [u.id, u]));
  const subjects = new Map<ID, number>();
  for (const e of d.enrollments) subjects.set(e.studentId, (subjects.get(e.studentId) ?? 0) + 1);
  const rows = d.students.map((s): StudentRow => {
    const u = userOf.get(s.userId);
    return {
      ...s,
      className: d.byId.class.get(d.classOf.get(s.id) ?? "")?.name,
      level: d.byId.class.get(d.classOf.get(s.id) ?? "")?.level,
      platformUsername: u?.username ?? "",
      hasSchoolUsername: !!s.schoolUsername,
      subjectCount: subjects.get(s.id) ?? 0,
      lastActive: u?.lastActive,
      needsSlip: s.status === "active" && needsActivation(u, passwords),
    };
  });
  const waiting = rows.filter((s) => s.needsSlip).map((s) => s.id);
  const mine = allStudents.filter((s) => s.schoolId === d.schoolId);
  const pupils = d.schoolId ? () => knownPupils(allStudents, schools, d.schoolId!) : () => new Map<string, string>();
  let known: Map<string, string> | undefined;
  return {
    state: READY,
    rows,
    unplaced: rows.filter((s) => !d.classOf.has(s.id)).length,
    waiting: { count: waiting.length, target: { ids: waiting } },
    classes: d.classes.map((c) => ({ ...c, studentCount: d.placements.filter((p) => p.classId === c.id).length })),
    form: {
      rulesFor: (classId) => studentRules(d.school!, d.byId.class.get(classId)?.level),
      takenEmails: new Set(users.flatMap((u) => (u.email ? [u.email.toLowerCase()] : []))),
      takenNumbers: new Set(mine.map((s) => s.studentNumber.toLowerCase())),
      takenSystemIds: systemIds(mine),
      takenIndexes: takenIndexNumbers(allStudents, schools),
      possibleMatch: (p) => (known ??= pupils()).get(pupilKey(p) ?? ""),
      previewNumber: (year) => nextStudentNumbers(d.school!, mine, [year])[0]!,
    },
    create: async (v) => ({ id: createStudents(d.schoolId!, d.sessionId, [{ ...v, classId: v.classId || undefined }], { autoEnroll: true })[0]!.id }),
    assign: (ids, classId, autoEnroll) => placeStudents(d.schoolId!, d.sessionId!, ids, classId, { autoEnroll }),
    exportRows: async () => rows,
    onExported: (format) => useStore.getState().audit({ schoolId: d.schoolId, action: "Students exported", target: `${rows.length} records (${format})`, category: "user" }),
  };
}

const toRow = (schoolId: ID, s: ApiStudent): StudentRow => ({
  ...toStudent(schoolId, s),
  className: s.class?.name ?? undefined,
  level: s.class?.level ?? undefined,
  platformUsername: s.username,
  hasSchoolUsername: !!s.school_username,
  subjectCount: s.subjects_count,
  lastActive: s.last_active_at ?? undefined,
  needsSlip: s.needs_slip,
});

export const studentBody = (v: StudentValues) => ({
  first_name: v.firstName.trim(),
  middle_name: v.middleName?.trim() || null,
  last_name: v.lastName.trim(),
  gender: v.gender,
  date_of_birth: v.dateOfBirth,
  admission_year: v.admissionYear,
  student_number: v.studentNumber ?? null,
  school_system_id: v.schoolSystemId ?? null,
  jhs_index_number: v.jhsIndexNumber ?? null,
  guardian_name: v.guardianName.trim(),
  guardian_phone: v.guardianPhone.trim(),
  email: v.email.trim() || null,
});

const PAGE = 50;
/** The table's columns the server can sort by. */
const SORT: Record<string, "name" | "student_number" | "class" | "last_active"> = { name: "name", num: "student_number", class: "class", active: "last_active" };

/** The table's question in the server's words. */
export function studentQuery(q: TableQuery) {
  const picked = (key: string) => (q.filters[key] && q.filters[key] !== "__all" ? q.filters[key] : undefined);
  const cls = picked("class");
  const sort = SORT[q.sort?.key ?? ""];
  return {
    ...(q.search.trim() ? { q: q.search.trim() } : {}),
    ...(cls ? { class_id: cls === "__none" ? "none" : cls } : {}),
    ...(picked("level") ? { level: picked("level") } : {}),
    ...(picked("status") ? { status: picked("status") as Student["status"] } : {}),
    ...(picked("gender") ? { gender: picked("gender") as Student["gender"] } : {}),
    ...(picked("signin") ? { sign_in: picked("signin") as "slip" | "never" } : {}),
    ...(sort ? { sort: (q.sort!.dir === "desc" ? `-${sort}` : sort) as typeof sort } : {}),
  };
}

const useSummary = (schoolId: ID | null, sessionId: ID | null) =>
  useQuery({
    queryKey: schoolKey(schoolId, "students", sessionId, "summary"),
    queryFn: async () => (await unwrap(api.GET("/v1/students/summary", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: usesApi("school") && !!schoolId,
    retry: retryUnlessRefused,
  });

function useApiSource(query: TableQuery): StudentsSource {
  const { schoolId, school, sessionId } = useScope();
  const client = useQueryClient();
  const headers = schoolId ? scope(schoolId, sessionId) : {};
  const asked = studentQuery(query);
  const students = useQuery({
    queryKey: schoolKey(schoolId, "students", sessionId, "list", JSON.stringify(asked), String(query.page)),
    queryFn: async ({ signal }) => {
      // Waits for a pause in the typing; a newer search cancels this one.
      await new Promise((r) => setTimeout(r, asked.q ? 250 : 0));
      signal.throwIfAborted();
      return unwrap(api.GET("/v1/students", { params: { query: { ...asked, page: query.page + 1, per_page: PAGE } }, headers, signal }));
    },
    enabled: !!schoolId,
    placeholderData: (before) => before,
    retry: retryUnlessRefused,
  });
  const summary = useSummary(schoolId, sessionId);
  const classes = useApiClasses(schoolId, sessionId);
  const list = (classes.data ?? []).map((c) => classOption({ schoolId: schoolId!, sessionId: sessionId! }, c));
  const waiting = summary.data?.needs_slip ?? 0;
  return {
    state: loadState(!!schoolId, students),
    rows: (students.data?.data ?? []).map((s) => toRow(schoolId!, s)),
    remote: { total: students.data?.meta.total ?? 0, sortable: Object.keys(SORT) },
    pageSize: PAGE,
    unplaced: summary.data?.unplaced ?? 0,
    waiting: { count: waiting, target: { waiting: true, count: waiting } },
    classes: list,
    form: serverForm(school, list),
    create: async (v, differentPerson) => {
      try {
        const { data } = await unwrap(api.POST("/v1/students", { headers, body: { ...studentBody(v), class_id: v.classId || null, ...(differentPerson ? { different_person: true } : {}) } }));
        await refreshSchool(client, schoolId!);
        return { id: data.id };
      } catch (e) {
        if (e instanceof ApiError && e.code === "POSSIBLE_DUPLICATE") return { ask: e.message };
        throw e;
      }
    },
    assign: async (ids, classId, registerSubjects) => {
      // The server takes 500 at a time.
      for (let i = 0; i < ids.length; i += 500) await unwrap(api.POST("/v1/classes/{class}/placements", { params: { path: { class: classId } }, headers, body: { student_ids: ids.slice(i, i + 500), register_subjects: registerSubjects } }));
      await refreshSchool(client, schoolId!);
    },
    exportRows: async () => (await unwrap(api.GET("/v1/students/export", { params: { query: asked }, headers }))).data.map((s) => toRow(schoolId!, s)),
    // The server recorded it when it answered.
    onExported: () => {},
  };
}

/** The server checks numbers, emails and look-alikes itself, and gives out the Student ID. */
export const serverForm = (school: School | null, classes: Pick<SchoolClass, "id" | "level">[]): StudentFormInfo => ({
  rulesFor: (classId) => studentRules(school!, classes.find((c) => c.id === classId)?.level),
  takenEmails: new Set(),
  takenIndexes: new Map(),
});

// ------------------------------------------------------------------ school usernames (spec section 10.1)

/** What the Students page says about school usernames; null when there's nothing to do. */
export type UsernamesSource = { kind: "no-code"; schoolName: string } | { kind: "waiting"; count: number; waec: string; generate: () => Promise<{ issued: number; notified: boolean }> } | null;

export const useUsernamesSource: (schoolId: ID) => UsernamesSource = usesApi("school") ? useApiUsernames : useDemoUsernames;

function useDemoUsernames(schoolId: ID): UsernamesSource {
  const school = useStore((s) => s.schools.find((x) => x.id === schoolId));
  const pending = useStore((s) => s.students.filter((st) => st.schoolId === schoolId && needsSchoolUsername(st, school)).length);
  const total = useStore((s) => s.students.filter((st) => st.schoolId === schoolId).length);
  if (!school || school.kind === "vacation" || total === 0 || !countryOf(school).waec) return null;
  if (!isValidWaec(school.waecCode)) return { kind: "no-code", schoolName: school.name };
  if (pending === 0) return null;
  return { kind: "waiting", count: pending, waec: school.waecCode, generate: async () => ({ issued: generateSchoolUsernames(schoolId), notified: true }) };
}

function useApiUsernames(schoolId: ID): UsernamesSource {
  const { school, sessionId } = useScope();
  const client = useQueryClient();
  const { data } = useSummary(schoolId, sessionId);
  if (!data || !school || school.kind === "vacation" || data.total === 0 || !data.uses_waec) return null;
  if (!data.waec_code) return { kind: "no-code", schoolName: school.name };
  if (data.needs_username === 0) return null;
  return {
    kind: "waiting",
    count: data.needs_username,
    waec: data.waec_code,
    generate: async () => {
      const { data: task } = await unwrap(api.POST("/v1/school-usernames", { headers: scope(schoolId) }));
      const result = await followTask(schoolId, task.task_id);
      await refreshSchool(client, schoolId);
      return { issued: result.issued ?? 0, notified: false };
    },
  };
}
