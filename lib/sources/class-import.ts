"use client";

import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { importClasses } from "@/lib/actions";
import { useApiProgrammes, useApiSubjects, useApiTeachers } from "@/lib/api/academic";
import { api, unwrap } from "@/lib/api/client";
import { inTurn } from "@/lib/api/import-wait";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, scope, useApiWorkspace } from "@/lib/api/workspace";
import { levelsOf } from "@/lib/promotion";
import { filledCells, issuesByRow } from "@/lib/sources/import-rows";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { usePlatformInfo } from "@/lib/sources/platform";
import { useStore } from "@/lib/store";
import type { ID } from "@/lib/types";
import type { ImportIssue } from "@/components/tables/import-wizard";

export const CLASS_COLUMNS = ["class", "year_group", "programme", "capacity", "class_teacher"] as const;
export type ClassImportRow = Record<(typeof CLASS_COLUMNS)[number], string>;

/** What one session of a school has, which a file of classes refers to (spec section 23.3). */
export interface SessionSetup {
  state: LoadState;
  levels: string[];
  programmes: { id: ID; name: string; code: string; catalogueId?: ID }[];
  subjects: { id: ID; name: string; code: string; catalogueId?: ID }[];
  /** Current teachers, who can be class teachers. */
  teachers: { id: ID; name: string; staffNumber: string }[];
}

export interface ClassImportSource {
  validate?: (rows: ClassImportRow[]) => ImportIssue[][];
  check?: (rows: ClassImportRow[]) => Promise<ImportIssue[][]>;
  /** Creates all of them or none; answers how many. */
  run: (rows: ClassImportRow[]) => Promise<number>;
}

export const useSessionSetup: (schoolId: ID | null, sessionId: ID | null) => SessionSetup = usesApi("school") ? useApiSetup : useDemoSetup;
export const useClassImport: (schoolId: ID, sessionId: ID) => ClassImportSource = usesApi("school") ? useApiSource : useDemoSource;

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

function useDemoSetup(schoolId: ID | null, sessionId: ID | null): SessionSetup {
  const school = useStore((s) => s.schools.find((x) => x.id === schoolId));
  const programmes = useStore((s) => s.programmes);
  const subjects = useStore((s) => s.subjects);
  const teachers = useStore((s) => s.teachers);
  return useMemo(
    () => ({
      state: READY,
      levels: levelsOf(school),
      programmes: programmes.filter((p) => p.sessionId === sessionId && !p.coversAll).sort(byName),
      subjects: subjects.filter((s) => s.sessionId === sessionId).sort(byName),
      teachers: teachers.filter((t) => t.schoolId === schoolId && t.status !== "inactive").map((t) => ({ id: t.id, name: `${t.title} ${t.firstName} ${t.lastName}`, staffNumber: t.staffNumber })).sort(byName),
    }),
    [school, programmes, subjects, teachers, schoolId, sessionId],
  );
}

function useApiSetup(schoolId: ID | null, sessionId: ID | null): SessionSetup {
  const workspace = useApiWorkspace(schoolId);
  const programmes = useApiProgrammes(schoolId, sessionId);
  const subjects = useApiSubjects(schoolId, sessionId);
  const teachers = useApiTeachers(schoolId, sessionId);
  return {
    state: loadState(!!schoolId && !!sessionId, workspace, programmes, subjects, teachers),
    levels: workspace.data?.levels ?? [],
    programmes: (programmes.data ?? []).map((p) => ({ id: p.id, name: p.name, code: p.code, catalogueId: p.catalogue_id ?? undefined })).sort(byName),
    subjects: (subjects.data ?? []).map((s) => ({ id: s.id, name: s.name, code: s.code, catalogueId: s.catalogue_id ?? undefined })).sort(byName),
    teachers: (teachers.data ?? []).filter((t) => t.status !== "inactive").map((t) => ({ id: t.id, name: `${t.title} ${t.first_name} ${t.last_name}`, staffNumber: t.staff_number })).sort(byName),
  };
}

/** Names as people type them: "SHS 1 A" and "shs1a" are the same (cpback ImportRows::nameKey). */
const key = (s: string | undefined) => (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

function useDemoSource(schoolId: ID, sessionId: ID): ClassImportSource {
  const setup = useDemoSetup(schoolId, sessionId);
  const classes = useStore((s) => s.classes);
  const most = usePlatformInfo().maxClassCapacity;
  const level = (v: string | undefined) => setup.levels.find((l) => key(l) === key(v));
  const programme = (v: string | undefined) => (key(v) ? (setup.programmes.find((p) => key(p.name) === key(v)) ?? setup.programmes.find((p) => key(p.code) === key(v))) : undefined);
  const teacher = (v: string | undefined) => setup.teachers.find((t) => key(t.staffNumber) === key(v));
  return {
    validate: (rows) => {
      const have = new Set(classes.filter((c) => c.sessionId === sessionId).map((c) => key(c.name)));
      const count = new Map<string, number>();
      rows.forEach((r) => count.set(key(r.class), (count.get(key(r.class)) ?? 0) + 1));
      return rows.map((r) => {
        const issues: ImportIssue[] = [];
        const name = key(r.class);
        if ((r.class ?? "").length > 60) issues.push({ field: "class", message: "Longer than 60 characters" });
        if (!name || r.class.length < 2) issues.push({ field: "class", message: r.class ? "Class name is too short" : "Missing class name" });
        else if (have.has(name)) issues.push({ field: "class", message: "A class with this name already exists this session", kind: "duplicate" });
        else if (count.get(name)! > 1) issues.push({ field: "class", message: "Same class twice in this file", kind: "duplicate" });
        if (!level(r.year_group)) issues.push({ field: "year_group", message: r.year_group ? "Not one of the school's year groups" : "Missing year group" });
        if (!programme(r.programme)) issues.push({ field: "programme", message: r.programme ? "The school doesn't offer this programme in this session" : "Missing programme" });
        if (!r.capacity) issues.push({ field: "capacity", message: "Missing capacity" });
        else if (!/^\d{1,6}$/.test(r.capacity) || +r.capacity < 1 || +r.capacity > most) issues.push({ field: "capacity", message: `Capacity must be a whole number from 1 to ${most}` });
        if (r.class_teacher && !teacher(r.class_teacher)) issues.push({ field: "class_teacher", message: "No current teacher has this staff ID" });
        return issues;
      });
    },
    run: async (rows) =>
      importClasses(
        schoolId,
        sessionId,
        rows.map((r) => ({ name: r.class, level: level(r.year_group)!, programmeId: programme(r.programme)!.id, capacity: +r.capacity, classTeacherId: r.class_teacher ? teacher(r.class_teacher)?.id : undefined })),
      ).length,
  };
}

function useApiSource(schoolId: ID, sessionId: ID): ClassImportSource {
  const client = useQueryClient();
  const call = (rows: ClassImportRow[]) => ({ headers: scope(schoolId, sessionId), body: { rows: filledCells(rows, CLASS_COLUMNS) } });
  return {
    check: async (rows) => issuesByRow((await inTurn(() => unwrap(api.POST("/v1/classes/import/check", call(rows))))).data.issues, rows.length),
    run: async (rows) => {
      const { data } = await inTurn(() => unwrap(api.POST("/v1/classes/import", call(rows))));
      await refreshSchool(client, schoolId);
      return data.created;
    },
  };
}
