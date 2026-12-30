"use client";

import { useMemo } from "react";
import { useHydrated, useStore } from "@/lib/store";
import { useNow } from "@/lib/use-now";
import { API_MODE, usesApi } from "@/lib/api/mode";
import { currentUserFrom, useMe } from "@/lib/api/identity";
import { useChosenWorkspace } from "@/lib/workspace-choice";
import { sessionsOf, toWorkspaceSchool, useApiWorkspace, useApiYears } from "@/lib/api/workspace";
import type { AcademicSession, AcademicYear, ID, Role, School, Student, Teacher, User } from "@/lib/types";
import { countryScopeOf } from "@/lib/country-scope";

export type Portal = "super-admin" | "school" | "vacation" | "teacher" | "student" | "parent";

export const PORTAL_HOME: Record<Portal, string> = {
  "super-admin": "/super-admin/dashboard",
  school: "/school/dashboard",
  vacation: "/school/vacation",
  teacher: "/teacher/dashboard",
  student: "/student/dashboard",
  parent: "/parent/dashboard",
};

/** Where to go after sign-in: the requested page, unless it belongs to another portal (e.g. left over from the previous user). */
export function destinationAfterSignIn(next: string | null, portal: Portal): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return PORTAL_HOME[portal];
  // Vacation coordinators work in the same /school pages, under the Vacation Classes portal.
  if (portal === "vacation" && (next === "/school" || next.startsWith("/school/"))) return next;
  const other = (Object.keys(PORTAL_HOME) as Portal[]).some((p) => p !== portal && p !== "vacation" && (next === `/${p}` || next.startsWith(`/${p}/`)));
  if (portal !== "school" && portal !== "vacation" && (next === "/school" || next.startsWith("/school/"))) return PORTAL_HOME[portal];
  return other ? PORTAL_HOME[portal] : next;
}

/**
 * The page asked for before sign-in (?next=). Read when it is needed, not with
 * useSearchParams: that hook would leave the whole sign-in form out of the page
 * the server sends, so nobody could see it until all the code had arrived.
 */
export const requestedPage = (): string | null => new URLSearchParams(window.location.search).get("next");

const PORTAL_KEPT = "katon360-portal";

/** The portal last signed in to in this browser, so the sign-in page can fetch its code ahead; a student's until known. Only which portal, never who. */
export function lastPortal(): Portal {
  try {
    const kept = localStorage.getItem(PORTAL_KEPT);
    return kept && kept in PORTAL_HOME ? (kept as Portal) : "student";
  } catch {
    return "student";
  }
}

export function rememberPortal(portal: Portal): void {
  try {
    localStorage.setItem(PORTAL_KEPT, portal);
  } catch {
    // A browser that keeps nothing only fetches the student's page ahead.
  }
}

/** Built-in roles map to their portal; custom roles fall back on scope (spec section 9). A Vacation Classes coordinator uses the vacation portal. */
export function portalFor(roles: Role[], schoolKind?: string | null): Portal {
  const keys = roles.map((r) => r.key);
  if (keys.includes("super_admin")) return "super-admin";
  if (keys.includes("vacation_coordinator")) return "vacation";
  if (keys.includes("school_admin")) return schoolKind === "vacation" ? "vacation" : "school";
  if (keys.includes("teacher")) return "teacher";
  if (keys.includes("student")) return "student";
  if (keys.includes("guardian")) return "parent";
  return roles.some((r) => r.scope === "platform") ? "super-admin" : "school";
}

export interface CurrentUser {
  user: User;
  roles: Role[];
  permissions: Set<string>;
  portal: Portal;
  /** The one country a country administrator is limited to; null means every country (spec section 9.2). */
  countryScope: ID | null;
  can: (perm: string | string[]) => boolean;
  /** Two-step sign-in, from the server; the demo has none. */
  twoFactor?: { enabled: boolean; required: boolean };
  /** Where a student or teacher works, from the server: their own school, and Vacation Classes while they are in it. The demo's come from useTenant. */
  workspaces?: Workspace[];
}

/** A workspace as the switcher shows it (spec section 49.1.1). */
export type Workspace = Pick<School, "id" | "kind" | "name" | "logoColor" | "logoUrl" | "countryId" | "regionId">;

/** The signed-in account. Chosen once, at build time: the server's account in API mode, the demo store's otherwise. */
export const useCurrentUser: () => CurrentUser | null = API_MODE ? useApiCurrentUser : useDemoCurrentUser;

/** Whether the app knows yet who is signed in, and where: the server has answered, or the demo store has loaded. */
export const useSessionReady: () => boolean = API_MODE ? useApiSessionReady : useHydrated;

function useApiSessionReady(): boolean {
  const { data, isPending } = useMe();
  const schoolId = useApiSchoolId();
  const workspace = useApiWorkspace(schoolId);
  const seesSessions = !!data?.permissions.includes("academic_sessions.view");
  const years = useApiYears(schoolId, seesSessions);
  if (isPending) return false;
  if (!usesApi("school") || !schoolId) return true;
  return !workspace.isPending && !(seesSessions && years.isPending);
}

function useApiCurrentUser(): CurrentUser | null {
  const { data } = useMe();
  return useMemo(() => (data ? currentUserFrom(data) : null), [data]);
}

function useDemoCurrentUser(): CurrentUser | null {
  const userId = useStore((s) => s.userId);
  const users = useStore((s) => s.users);
  const roles = useStore((s) => s.roles);
  const schools = useStore((s) => s.schools);
  return useMemo(() => {
    const user = users.find((u) => u.id === userId);
    if (!user) return null;
    const userRoles = roles.filter((r) => user.roleId === r.id);
    const permissions = new Set(userRoles.flatMap((r) => r.permissions));
    const kind = schools.find((s) => s.id === user.schoolId)?.kind;
    return {
      user,
      roles: userRoles,
      permissions,
      portal: portalFor(userRoles, kind),
      countryScope: countryScopeOf(user),
      can: (perm) => (Array.isArray(perm) ? perm.some((p) => permissions.has(p)) : permissions.has(perm)),
    };
  }, [userId, users, roles, schools]);
}

/**
 * The tenant the current user is working in. School users are pinned to their
 * own school; the Super Admin only has a tenant while "entered" into one.
 */
type Tenant = { schoolId: ID | null; school: School | null; isImpersonating: boolean; workspaces: Workspace[] };

export const useTenant: () => Tenant = API_MODE ? useApiTenant : useDemoTenant;

/** On the server: a school user's own school or the workspace they switched to, or the school the Super Administrator has opened. The server decides who may open which. */
function useApiSchoolId(): ID | null {
  const me = useCurrentUser();
  const opened = useStore((s) => s.actingSchoolId);
  const chosen = useChosenWorkspace((s) => s.id);
  // A choice the person has since left (their batch closed) is no longer in the list, so they are back in their own school.
  if (me?.user.schoolId) return me.workspaces?.some((w) => w.id === chosen) ? chosen : me.user.schoolId;
  return usesApi("school") && me?.portal === "super-admin" && !me.countryScope ? opened : null;
}

function useApiTenant(): Tenant {
  const me = useCurrentUser();
  const own = !!me?.user.schoolId;
  const choices = me?.workspaces;
  const schoolId = useApiSchoolId();
  const { data } = useApiWorkspace(schoolId);
  return useMemo(() => {
    const school = data ? toWorkspaceSchool(data) : null;
    // A school that couldn't be opened isn't "entered": its pages are refused instead of showing empty.
    return { schoolId, school, isImpersonating: !own && !!school, workspaces: own && school ? (choices?.length ? choices.map((w) => (w.id === school.id ? school : w)) : [school]) : [] };
  }, [own, choices, schoolId, data]);
}

function useDemoTenant(): Tenant {
  const me = useCurrentUser();
  const actingSchoolId = useStore((s) => s.actingSchoolId);
  const workspaceSchoolId = useStore((s) => s.workspaceSchoolId);
  const schools = useStore((s) => s.schools);
  const students = useStore((s) => s.students);
  const teachers = useStore((s) => s.teachers);
  return useMemo(() => {
    // A user's workspaces: their home school plus any tenant (e.g. Vacation
    // Classes) where they also teach or study right now. Records a closed batch
    // left behind (teachers released, students withdrawn) don't count, so the
    // switcher only appears for someone genuinely in both (spec section 49.1.1).
    const ids = new Set<ID>();
    if (me?.user.schoolId) ids.add(me.user.schoolId);
    if (me && (me.portal === "teacher" || me.portal === "student")) {
      const live = (id: ID) => schools.some((s) => s.id === id && s.status === "active");
      if (me.portal === "student") students.filter((s) => s.userId === me.user.id && s.status === "active" && live(s.schoolId)).forEach((s) => ids.add(s.schoolId));
      else teachers.filter((t) => t.userId === me.user.id && t.status === "active" && live(t.schoolId)).forEach((t) => ids.add(t.schoolId));
    }
    const workspaces = schools.filter((s) => ids.has(s.id));
    const home = me?.user.schoolId ?? (me?.portal === "super-admin" ? actingSchoolId : null);
    const schoolId = workspaceSchoolId && ids.has(workspaceSchoolId) ? workspaceSchoolId : home;
    return {
      schoolId,
      school: schools.find((s) => s.id === schoolId) ?? null,
      isImpersonating: !me?.user.schoolId && !!actingSchoolId,
      workspaces,
    };
  }, [me, actingSchoolId, workspaceSchoolId, schools, students, teachers]);
}

export function sessionLabel(session: AcademicSession | undefined, years: { id: ID; name: string }[]): string {
  if (!session) return "No session";
  const year = years.find((y) => y.id === session.academicYearId);
  return `${year?.name ?? ""} — ${session.name}`;
}

export interface SessionScope {
  sessions: AcademicSession[];
  years: AcademicYear[];
  active: AcademicSession | undefined;
  /** The session being viewed: the one picked on the Academic Sessions page, or the active one. */
  current: AcademicSession | undefined;
  sessionId: ID | null;
  label: string;
  isActive: boolean;
}

/** Sessions for a school plus the one selected in the header (spec section 6.5). */
export const useAcademicSession: (schoolId: ID | null) => SessionScope = API_MODE ? useApiAcademicSession : useDemoAcademicSession;

function useApiAcademicSession(schoolId: ID | null): SessionScope {
  const me = useCurrentUser();
  const { data: workspace } = useApiWorkspace(schoolId);
  const { data: apiYears } = useApiYears(schoolId, !!me?.can("academic_sessions.view"));
  // Only which session is being looked at; no records.
  const selected = useStore((s) => (schoolId ? s.sessionBySchool[schoolId] : undefined));
  return useMemo(() => {
    const { sessions, years } = schoolId ? sessionsOf(schoolId, apiYears, workspace?.active_session) : { sessions: [], years: [] };
    const active = sessions.find((x) => x.status === "active");
    const current = sessions.find((x) => x.id === selected) ?? active ?? sessions[0];
    return { sessions, years, active, current, sessionId: current?.id ?? null, label: sessionLabel(current, years), isActive: !!current && current.id === active?.id };
  }, [schoolId, apiYears, workspace, selected]);
}

function useDemoAcademicSession(schoolId: ID | null): SessionScope {
  const sessions = useStore((s) => s.academicSessions);
  const years = useStore((s) => s.academicYears);
  const selected = useStore((s) => (schoolId ? s.sessionBySchool[schoolId] : undefined));
  const students = useStore((s) => s.students);
  const placements = useStore((s) => s.placements);
  const me = useCurrentUser();
  const now = useNow(60_000);
  const isStudent = me?.portal === "student";
  return useMemo(() => {
    const mine = sessions
      .filter((x) => x.schoolId === schoolId)
      // Students lose a closed vacation batch once its access period ends (spec section 49.1.7); staff keep every record.
      .filter((x) => !isStudent || !x.batch?.closeout?.accessUntil || Date.parse(x.batch.closeout.accessUntil) >= now)
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
    const active = mine.find((x) => x.status === "active");
    // A graduate opens on their last session, not one they were never in (spec section 22.4).
    const alumnus = isStudent ? students.find((x) => x.userId === me?.user.id && x.schoolId === schoolId && x.status === "graduated") : undefined;
    const last = alumnus ? mine.find((x) => placements.some((p) => p.studentId === alumnus.id && p.sessionId === x.id)) : undefined;
    const current = mine.find((x) => x.id === selected) ?? last ?? active ?? mine[0];
    const myYears = years.filter((y) => y.schoolId === schoolId).sort((a, b) => b.name.localeCompare(a.name));
    return {
      sessions: mine,
      years: myYears,
      active,
      current,
      sessionId: current?.id ?? null,
      label: sessionLabel(current, myYears),
      isActive: !!current && current.id === active?.id,
    };
  }, [sessions, years, schoolId, selected, isStudent, now, students, placements, me]);
}

/** schoolId + sessionId for the screen being rendered — the tenancy + session scope. */
export function useScope() {
  const { schoolId, school } = useTenant();
  const session = useAcademicSession(schoolId);
  return { schoolId, school, sessionId: session.sessionId, session };
}

/** The signed-in user's teacher record in the current workspace. */
export function useMyTeacher(): Teacher | null {
  const me = useCurrentUser();
  const { schoolId } = useTenant();
  const teachers = useStore((s) => s.teachers);
  return useMemo(() => teachers.find((t) => t.userId === me?.user.id && t.schoolId === schoolId) ?? null, [teachers, me, schoolId]);
}

/** The signed-in user's student record in the current workspace. */
export function useMyStudent(): Student | null {
  const me = useCurrentUser();
  const { schoolId } = useTenant();
  const students = useStore((s) => s.students);
  return useMemo(() => students.find((t) => t.userId === me?.user.id && t.schoolId === schoolId) ?? null, [students, me, schoolId]);
}

export const teacherName = (t: Teacher | undefined | null) => (t ? [t.title, t.firstName, t.middleName, t.lastName].filter(Boolean).join(" ") : "Unassigned");
export const studentName = (s: Student | undefined | null) => (s ? [s.firstName, s.middleName, s.lastName].filter(Boolean).join(" ") : "Unknown");
