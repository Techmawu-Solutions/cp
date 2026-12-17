"use client";

import { useMemo } from "react";
import { useApiClasses } from "@/lib/api/academic";
import { usesApi } from "@/lib/api/mode";
import { useApiSchools } from "@/lib/api/schools";
import { sessionsOf, toWorkspaceSchool, useApiWorkspace, useApiYears } from "@/lib/api/workspace";
import { countryIdOf } from "@/lib/data/geography";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { classOption } from "@/lib/sources/students";
import { sessionLabel } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { AcademicSession, AcademicYear, ID, School, SchoolClass } from "@/lib/types";

/** Where a Super Administrator's file goes (spec section 23.1): a school of the country, and one of its sessions. */
export interface ImportTarget {
  /** The country's schools to choose from, by name. */
  schools: LoadState & { rows: School[] };
  /** The school chosen, once its details are known. */
  school: School | undefined;
  /** Its details are on their way. */
  opening: LoadState;
  sessions: { id: ID; label: string; active: boolean }[];
  sessionId: ID | undefined;
  classes: SchoolClass[];
}

export const useImportTarget: (countryId: ID, schoolId: ID | undefined, chosenSession: ID | undefined) => ImportTarget = usesApi("schools") && usesApi("school") ? useApiTarget : useDemoTarget;

/** Not Vacation Classes, which its coordinator manages. */
const choices = (schools: School[], countryId: ID) => schools.filter((s) => s.kind !== "vacation" && s.status !== "archived" && countryIdOf(s) === countryId).sort((a, b) => a.name.localeCompare(b.name));
const byName = (a: SchoolClass, b: SchoolClass) => a.name.localeCompare(b.name);

function pickSession(sessions: AcademicSession[], years: AcademicYear[], chosen: ID | undefined) {
  const sorted = [...sessions].sort((a, b) => b.startDate.localeCompare(a.startDate));
  return {
    sessions: sorted.map((s) => ({ id: s.id, label: sessionLabel(s, years), active: s.status === "active" })),
    sessionId: chosen ?? sorted.find((s) => s.status === "active")?.id ?? sorted[0]?.id,
  };
}

function useDemoTarget(countryId: ID, schoolId: ID | undefined, chosenSession: ID | undefined): ImportTarget {
  const schools = useStore((s) => s.schools);
  const sessions = useStore((s) => s.academicSessions);
  const years = useStore((s) => s.academicYears);
  const classes = useStore((s) => s.classes);
  const rows = useMemo(() => choices(schools, countryId), [schools, countryId]);
  const picked = pickSession(sessions.filter((s) => s.schoolId === schoolId), years.filter((y) => y.schoolId === schoolId), chosenSession);
  return {
    schools: { ...READY, rows },
    school: schools.find((s) => s.id === schoolId),
    opening: READY,
    ...picked,
    classes: useMemo(() => classes.filter((c) => c.sessionId === picked.sessionId).sort(byName), [classes, picked.sessionId]),
  };
}

function useApiTarget(countryId: ID, schoolId: ID | undefined, chosenSession: ID | undefined): ImportTarget {
  const id = schoolId ?? null;
  const schools = useApiSchools();
  const workspace = useApiWorkspace(id);
  const years = useApiYears(id, true);
  const rows = useMemo(() => choices(schools.data ?? [], countryId), [schools.data, countryId]);
  const all = id ? sessionsOf(id, years.data, workspace.data?.active_session) : { sessions: [], years: [] };
  const picked = pickSession(all.sessions, all.years, chosenSession);
  const classes = useApiClasses(id, picked.sessionId ?? null);
  return {
    schools: { ...loadState(true, schools), rows },
    school: workspace.data ? toWorkspaceSchool(workspace.data) : undefined,
    opening: loadState(!!id, workspace, years, ...(picked.sessionId ? [classes] : [])),
    ...picked,
    classes: (classes.data ?? []).map((c) => classOption({ schoolId: id!, sessionId: picked.sessionId! }, c)).sort(byName),
  };
}
