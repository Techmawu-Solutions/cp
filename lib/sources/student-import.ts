"use client";

import { useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createStudents } from "@/lib/actions";
import { api, unwrap } from "@/lib/api/client";
import { IMPORT_QUEUE_WAIT_MS, inTurn, waitsForOthers } from "@/lib/api/import-wait";
import { usesApi } from "@/lib/api/mode";
import { followTask, refreshSchool, scope, toWorkspaceSchool, useApiWorkspace } from "@/lib/api/workspace";
import { filledCells, issuesByRow } from "@/lib/sources/import-rows";
import type { SlipTarget } from "@/lib/sources/slips";
import { needsActivation } from "@/lib/activation";
import { useStore } from "@/lib/store";
import { checkStudentRows, jhsOf, ownNumberOf, parseBirthDate, type StudentColumn, type StudentRow } from "@/lib/student-import";
import { studentRules, type StudentRules } from "@/lib/students";
import type { ID, SchoolClass, Student } from "@/lib/types";
import type { ImportIssue } from "@/components/tables/import-wizard";

export interface StudentImportResult {
  created: number;
  /** Left out because they were added by someone else in the meantime. */
  skipped: number;
  invited: number;
  /** Those with no email, who start with a printed slip. */
  waiting: number;
  slips: SlipTarget;
}

/** A file of students (spec section 23.2): checked and written in the browser, or by the server in the background. */
export interface StudentImportSource {
  rules: StudentRules;
  /** Whose phone numbers those without a country code are. */
  countryId: ID | undefined;
  /** The rules for a row, by the class named in it. */
  rulesFor: (className: string) => StudentRules;
  validate?: (rows: StudentRow[]) => ImportIssue[][];
  check?: (rows: StudentRow[]) => Promise<ImportIssue[][]>;
  start: (rows: StudentRow[], opts: { approved: ReadonlySet<StudentRow>; registerSubjects: boolean; onProgress: (done: number, total: number, waiting?: boolean) => void }) => Promise<StudentImportResult>;
}

export const useStudentImport: (schoolId: ID, sessionId: ID | null, classes: SchoolClass[]) => StudentImportSource = usesApi("school") ? useApiSource : useDemoSource;

const key = (s: string | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

function useDemoSource(schoolId: ID, sessionId: ID | null, classes: SchoolClass[]): StudentImportSource {
  const allStudents = useStore((s) => s.students);
  const schools = useStore((s) => s.schools);
  const users = useStore((s) => s.users);
  const school = schools.find((x) => x.id === schoolId)!;
  const rules = useMemo(() => studentRules(school), [school]);
  const classByName = useMemo(() => new Map(classes.map((c) => [key(c.name), c])), [classes]);
  const rulesFor = useCallback((className: string) => studentRules(school, classByName.get(key(className))?.level), [school, classByName]);
  const validate = useCallback(
    (rows: StudentRow[]) =>
      checkStudentRows(rows, {
        rules,
        rulesFor,
        schoolId,
        students: allStudents,
        schools,
        users,
        emails: new Set(users.flatMap((u) => (u.email ? [u.email.toLowerCase()] : []))),
        isClass: (name) => classByName.has(key(name)),
        hasClasses: classes.length > 0,
      }),
    [allStudents, schools, users, classes, classByName, rules, rulesFor, schoolId],
  );
  return {
    rules,
    countryId: school.countryId,
    rulesFor,
    validate,
    start: async (rows, { registerSubjects }) => {
      const created = createStudents(
        schoolId,
        sessionId,
        rows.map((r) => ({
          studentNumber: rulesFor(r.class ?? "").ownNumber !== "none" ? ownNumberOf(r, "student_number") : undefined,
          jhsIndexNumber: (rulesFor(r.class ?? "").jhsIndex !== "none" && jhsOf(r, rules)) || undefined,
          schoolSystemId: (rulesFor(r.class ?? "").ownId && ownNumberOf(r, "school_system_id")) || undefined,
          admissionYear: Number(r.admission_year) || new Date().getFullYear(),
          firstName: r.first_name.trim(),
          middleName: r.middle_name?.trim() || undefined,
          lastName: r.last_name.trim(),
          gender: /^f/i.test(r.gender ?? "") ? "F" : "M",
          dateOfBirth: parseBirthDate(r.date_of_birth) ?? "",
          guardianName: r.guardian_name ?? "",
          guardianPhone: r.guardian_phone ?? "",
          email: r.email,
          classId: r.class ? classByName.get(key(r.class))?.id : undefined,
        })),
        { autoEnroll: registerSubjects, source: "import" },
      );
      // Someone who came with their Vacation Classes account has a password already.
      const now = useStore.getState();
      const account = (s: Student) => now.users.find((u) => u.id === s.userId);
      const noEmail = created.filter((s) => needsActivation(account(s), now.passwords)).map((s) => s.id);
      return { created: created.length, skipped: 0, invited: created.filter((s) => account(s)?.email && account(s)?.status === "invited").length, waiting: noEmail.length, slips: { ids: noEmail } };
    },
  };
}

const COLUMNS: StudentColumn[] = ["student_number", "school_system_id", "first_name", "middle_name", "last_name", "gender", "date_of_birth", "admission_year", "jhs_index_number", "class", "guardian_name", "guardian_phone", "email"];

/** Only the columns the server reads, and those with something in them. */
export function importRows(rows: Partial<StudentRow>[], approved?: ReadonlySet<Partial<StudentRow>>): Record<string, string>[] {
  return filledCells(rows, COLUMNS).map((r, i) => (approved?.has(rows[i]!) ? { ...r, different_person: "1" } : r));
}

function useApiSource(schoolId: ID, sessionId: ID | null, classes: SchoolClass[]): StudentImportSource {
  // Named by the caller: a Super Administrator imports into a school they haven't opened.
  const workspace = useApiWorkspace(schoolId).data;
  const school = workspace ? toWorkspaceSchool(workspace) : null;
  const client = useQueryClient();
  const headers = scope(schoolId, sessionId);
  const rulesFor = (className: string) => studentRules(school!, classes.find((c) => key(c.name) === key(className))?.level);
  return {
    rules: studentRules(school!),
    countryId: school!.countryId,
    rulesFor,
    check: async (rows) => {
      const { data } = await inTurn(() => unwrap(api.POST("/v1/students/import/check", { headers, body: { rows: importRows(rows) } })));
      return issuesByRow(data.issues, rows.length);
    },
    start: async (rows, { approved, registerSubjects, onProgress }) => {
      onProgress(0, rows.length);
      const { data } = await inTurn(() => unwrap(api.POST("/v1/students/import", { headers, body: { rows: importRows(rows, approved), register_subjects: registerSubjects } })));
      const done = await followTask(schoolId, data.task_id, (t, waited) => onProgress(t.done, t.total, waitsForOthers(t.status, waited)), IMPORT_QUEUE_WAIT_MS);
      await refreshSchool(client, schoolId);
      const waiting = done.no_email ?? 0;
      return { created: done.created ?? 0, skipped: done.skipped ?? 0, invited: done.invited ?? 0, waiting, slips: { taskId: data.task_id, count: waiting } };
    },
  };
}
