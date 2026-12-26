"use client";

import { realClasses } from "@/lib/teaching-groups";
import { useQueryClient } from "@tanstack/react-query";
import { activateSession, copyStructure, createAcademicYear } from "@/lib/actions";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { followTask, refreshSchool, scope, useApiYears } from "@/lib/api/workspace";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { AcademicSession, ID } from "@/lib/types";
import type { YearValues } from "@/components/academic/forms";

/** The Academic Sessions page (spec section 6). The years and sessions themselves come with useScope(). */
export interface SessionsSource {
  state: LoadState;
  counts: (sessionId: ID) => { classes: number; subjects: number; students: number };
  createYear: (v: YearValues) => unknown;
  saveDates: (s: AcademicSession, startDate: string, endDate: string) => unknown;
  activate: (s: AcademicSession) => unknown;
  /** Until when making this session active can still be undone (spec section 6.5). Only the Super Administrator, and only on the server. */
  undoUntil: (sessionId: ID) => string | null;
  undoActivation: (s: AcademicSession) => unknown;
  copy: (from: ID, to: ID, carryStudents: boolean) => Promise<{ programmes: number; classes: number; subjects: number; students: number }>;
}

export const useSessionsSource: () => SessionsSource = usesApi("school") ? useApiSessions : useDemoSessions;

const NONE = { classes: 0, subjects: 0, students: 0 };

function useDemoSessions(): SessionsSource {
  const { schoolId } = useScope();
  const db = useStore();
  return {
    state: READY,
    counts: (sid) => ({ classes: realClasses(db.classes).filter((c) => c.sessionId === sid).length, students: db.placements.filter((p) => p.sessionId === sid).length, subjects: db.subjects.filter((s) => s.sessionId === sid).length }),
    createYear: (v) => createAcademicYear(schoolId!, { name: v.name, startDate: v.startDate, endDate: v.endDate, type: v.type, sessions: v.sessions }),
    saveDates: (s, startDate, endDate) => {
      const st = useStore.getState();
      st.update("academicSessions", s.id, { startDate, endDate });
      st.audit({ schoolId: s.schoolId, action: "Academic session updated", target: `${s.name}: ${startDate} → ${endDate}`, category: "academic" });
    },
    activate: (s) => activateSession(s.id),
    undoUntil: () => null,
    undoActivation: () => {},
    copy: async (from, to, carryStudents) => copyStructure(from, to, { carryStudents }),
  };
}

function useApiSessions(): SessionsSource {
  const { schoolId } = useScope();
  const client = useQueryClient();
  const years = useApiYears(schoolId, true);
  const counts = new Map((years.data ?? []).flatMap((y) => y.sessions.map((s) => [s.id, s.counts ?? NONE])));
  const undo = new Map((years.data ?? []).flatMap((y) => y.sessions.map((s) => [s.id, s.undo_until])));
  const headers = schoolId ? scope(schoolId) : {};
  const refresh = () => refreshSchool(client, schoolId!);
  return {
    state: loadState(!!schoolId, years),
    counts: (sid) => counts.get(sid) ?? NONE,
    createYear: async (v) => {
      const sessions = v.sessions.map((s) => ({ name: s.name, start_date: s.startDate, end_date: s.endDate }));
      await unwrap(api.POST("/v1/academic-years", { headers, body: { name: v.name, start_date: v.startDate, end_date: v.endDate, type: v.type, sessions } }));
      await refresh();
    },
    saveDates: async (s, startDate, endDate) => {
      await unwrap(api.PATCH("/v1/academic-sessions/{academicSession}", { params: { path: { academicSession: s.id } }, headers, body: { start_date: startDate, end_date: endDate } }));
      await refresh();
    },
    activate: async (s) => {
      await unwrap(api.POST("/v1/academic-sessions/{academicSession}/activate", { params: { path: { academicSession: s.id } }, headers }));
      await refresh();
    },
    undoUntil: (sid) => undo.get(sid) ?? null,
    undoActivation: async (s) => {
      await unwrap(api.POST("/v1/academic-sessions/{academicSession}/undo-activation", { params: { path: { academicSession: s.id } }, headers }));
      await refresh();
    },
    copy: async (from, to, carryStudents) => {
      const { data } = await unwrap(api.POST("/v1/academic-sessions/{academicSession}/copy-structure", { params: { path: { academicSession: to } }, headers, body: { from_session_id: from, carry_students: carryStudents } }));
      const made = await followTask(schoolId!, data.task_id);
      await refresh();
      return { programmes: made.programmes ?? 0, classes: made.classes ?? 0, subjects: made.subjects ?? 0, students: made.students ?? 0 };
    },
  };
}
