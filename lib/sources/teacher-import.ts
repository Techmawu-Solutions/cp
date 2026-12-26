"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createTeachers } from "@/lib/actions";
import { api, unwrap } from "@/lib/api/client";
import { IMPORT_QUEUE_WAIT_MS, inTurn, waitsForOthers } from "@/lib/api/import-wait";
import { usesApi } from "@/lib/api/mode";
import { badNames, capitals, importPhone, phoneProblem } from "@/lib/import-text";
import { followTask, refreshSchool, scope, useApiWorkspace } from "@/lib/api/workspace";
import { filledCells, issuesByRow } from "@/lib/sources/import-rows";
import { useStore } from "@/lib/store";
import type { ID, Teacher } from "@/lib/types";
import type { ImportIssue } from "@/components/tables/import-wizard";

export const TEACHER_COLUMNS = ["title", "first_name", "middle_name", "last_name", "gender", "email", "phone", "staff_id", "specialization"] as const;
export type TeacherRow = Record<(typeof TEACHER_COLUMNS)[number], string>;

/** A row as it is checked and kept: names and staff IDs in capitals, the phone as digits only. */
export const tidyTeacherRow = (r: TeacherRow, countryId: ID | undefined): TeacherRow => ({ ...capitals(r, ["first_name", "middle_name", "last_name", "gender", "staff_id"]), ...("phone" in r ? { phone: importPhone(r.phone, countryId) } : {}) });

/** A file of teachers for one school (spec section 23.1): checked and written in the browser, or by the server in the background. */
export interface TeacherImportSource {
  /** Whose phone numbers those without a country code are. */
  countryId: ID | undefined;
  validate?: (rows: TeacherRow[]) => ImportIssue[][];
  check?: (rows: TeacherRow[]) => Promise<ImportIssue[][]>;
  /** `skipped`: those added by someone else in the meantime. */
  start: (rows: TeacherRow[], onProgress: (done: number, total: number, waiting?: boolean) => void) => Promise<{ created: number; skipped: number }>;
}

export const useTeacherImport: (schoolId: ID) => TeacherImportSource = usesApi("school") ? useApiSource : useDemoSource;

const key = (s: string | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const TITLES: Teacher["title"][] = ["Mr.", "Mrs.", "Ms.", "Dr.", "Rev."];
const titleOf = (v: string) => TITLES.find((t) => key(t) === key(v));

function useDemoSource(schoolId: ID): TeacherImportSource {
  const users = useStore((s) => s.users);
  const teachers = useStore((s) => s.teachers);
  const countryId = useStore((s) => s.schools.find((x) => x.id === schoolId)?.countryId);
  const validate = useCallback(
    (rows: TeacherRow[]): ImportIssue[][] => {
      const emails = new Set(users.flatMap((u) => (u.email ? [u.email.toLowerCase()] : [])));
      const staffIds = new Set(teachers.filter((t) => t.schoolId === schoolId).map((t) => t.staffNumber.toLowerCase()));
      const count = (f: (r: TeacherRow) => string) => rows.reduce((m, r) => (f(r) ? m.set(f(r), (m.get(f(r)) ?? 0) + 1) : m), new Map<string, number>());
      const fileEmails = count((r) => (r.email ?? "").trim().toLowerCase());
      const fileStaff = count((r) => (r.staff_id ?? "").trim().toLowerCase());
      return rows.map((r) => {
        const issues: ImportIssue[] = [];
        const email = (r.email ?? "").trim().toLowerCase();
        const staff = (r.staff_id ?? "").trim().toLowerCase();
        if (!r.first_name || !r.last_name) issues.push({ field: r.first_name ? "last_name" : "first_name", message: "Missing name" });
        issues.push(...badNames(r, { first_name: "first name", middle_name: "middle name", last_name: "last name" }));
        const phone = r.phone && phoneProblem(r.phone, "Phone number", "Invalid phone number");
        if (phone) issues.push({ field: "phone", message: phone });
        if (!/^\S+@\S+\.\S+$/.test(email)) issues.push({ field: "email", message: email ? "Invalid email" : "Missing email" });
        else if (emails.has(email)) issues.push({ field: "email", message: "A user with this email already exists", kind: "duplicate" });
        else if ((fileEmails.get(email) ?? 0) > 1) issues.push({ field: "email", message: "Same email twice in this file", kind: "duplicate" });
        if (staff && staffIds.has(staff)) issues.push({ field: "staff_id", message: "Staff ID already used at this school", kind: "duplicate" });
        else if (staff && (fileStaff.get(staff) ?? 0) > 1) issues.push({ field: "staff_id", message: "Same staff ID twice in this file", kind: "duplicate" });
        if (r.title && !titleOf(r.title)) issues.push({ field: "title", message: "Title must be Mr., Mrs., Ms., Dr. or Rev." });
        if (r.gender && !/^(m|f|male|female)$/i.test(r.gender)) issues.push({ field: "gender", message: "Invalid gender" });
        if (!staff) issues.push({ field: "staff_id", message: "Staff ID will be generated", kind: "warning" });
        return issues;
      });
    },
    [users, teachers, schoolId],
  );
  return {
    countryId,
    validate,
    start: async (rows) => {
      const created = createTeachers(
        schoolId,
        rows.map((r) => {
          const female = /^f/i.test(r.gender ?? "") || /^(mrs|ms)/i.test(r.title ?? "");
          return { title: titleOf(r.title ?? "") ?? (female ? "Ms." : "Mr."), firstName: r.first_name.trim(), middleName: r.middle_name?.trim() || undefined, lastName: r.last_name.trim(), gender: female ? "F" : "M", email: r.email.trim().toLowerCase(), phone: r.phone ?? "", staffNumber: r.staff_id, specialization: r.specialization ?? "", status: "active" };
        }),
      );
      return { created: created.length, skipped: 0 };
    },
  };
}

const cells = (rows: TeacherRow[]) => filledCells(rows, TEACHER_COLUMNS);

function useApiSource(schoolId: ID): TeacherImportSource {
  const client = useQueryClient();
  const headers = scope(schoolId);
  const workspace = useApiWorkspace(schoolId).data;
  return {
    countryId: workspace?.country.code.toLowerCase(),
    check: async (rows) => issuesByRow((await inTurn(() => unwrap(api.POST("/v1/teachers/import/check", { headers, body: { rows: cells(rows) } })))).data.issues, rows.length),
    start: async (rows, onProgress) => {
      onProgress(0, rows.length);
      const { data } = await inTurn(() => unwrap(api.POST("/v1/teachers/import", { headers, body: { rows: cells(rows) } })));
      const done = await followTask(schoolId, data.task_id, (t, waited) => onProgress(t.done, t.total, waitsForOthers(t.status, waited)), IMPORT_QUEUE_WAIT_MS);
      await refreshSchool(client, schoolId);
      return { created: done.created ?? 0, skipped: done.skipped ?? 0 };
    },
  };
}
