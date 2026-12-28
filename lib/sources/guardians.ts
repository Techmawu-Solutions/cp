"use client";

import { nameBody } from "@/lib/names";
import type { NameParts } from "@/lib/names";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addGuardian, removeGuardianLink } from "@/lib/actions";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { loadState, READY, Refused, type LoadState } from "@/lib/sources/load";
import { studentName, useTenant } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { GuardianRelationship, ID } from "@/lib/types";

export interface ParentRow {
  id: ID;
  name: string;
  email?: string;
  phone?: string;
  avatarColor?: string;
  status: string;
  lastActive?: string;
  children: { linkId: ID; studentId: ID; name: string; relationship: GuardianRelationship }[];
}

/** The Parents & Guardians page (spec section 22.3): every parent account, by name, with the students it follows. */
export const useParentsSource: () => { state: LoadState; rows: ParentRow[] } = usesApi("school") ? useApiParents : useDemoParents;

function useDemoParents() {
  const { school } = useTenant();
  const links = useStore((s) => s.guardianLinks);
  const users = useStore((s) => s.users);
  const students = useStore((s) => s.students);
  const byParent = new Map<ID, ParentRow["children"]>();
  for (const l of links) {
    const student = l.schoolId === school?.id ? students.find((s) => s.id === l.studentId) : undefined;
    if (student) byParent.set(l.guardianUserId, [...(byParent.get(l.guardianUserId) ?? []), { linkId: l.id, studentId: student.id, name: studentName(student), relationship: l.relationship }]);
  }
  const rows = [...byParent].flatMap(([id, children]): ParentRow[] => {
    const u = users.find((x) => x.id === id);
    return u ? [{ id, name: u.name, email: u.email, phone: u.phone, avatarColor: u.avatarColor, status: u.status, lastActive: u.lastActive, children }] : [];
  });
  return { state: READY, rows: rows.sort((a, b) => a.name.localeCompare(b.name)) };
}

function useApiParents() {
  const { schoolId, school } = useTenant();
  const on = !!schoolId && !!school?.parentAccess;
  const parents = useQuery({
    queryKey: schoolKey(schoolId, "guardians"),
    queryFn: async () => (await unwrap(api.GET("/v1/guardians", { headers: scope(schoolId!) }))).data,
    enabled: on,
    retry: retryUnlessRefused,
  });
  const rows = (parents.data ?? []).map(
    (p): ParentRow => ({
      id: p.id,
      name: p.name,
      email: p.email ?? undefined,
      phone: p.phone ?? undefined,
      avatarColor: p.avatar_color,
      status: p.account_status,
      lastActive: p.last_active_at ?? undefined,
      children: p.children.map((c) => ({ linkId: c.link_id, studentId: c.student_id, name: c.name, relationship: c.relationship })),
    }),
  );
  return { state: loadState(on, parents), rows };
}

// ------------------------------------------------------------------ one student's parents

export interface Guardian {
  linkId: ID;
  name: string;
  email?: string;
  /** What they sign in with when they have no email. */
  username?: string;
  phone?: string;
  relationship: GuardianRelationship;
  status: string;
}

export interface GuardianInput extends NameParts {
  /** Empty when they have none: they then sign in with a username and a one-time code. */
  email: string;
  phone: string;
  relationship: GuardianRelationship;
}

/** Linking and unlinking parents. `add` answers whether they still have to choose a password, rather than known already. */
export const useGuardianActions: (studentId: ID) => { add: (v: GuardianInput) => Promise<{ invited: boolean; linkId: ID }>; remove: (linkId: ID) => unknown } = usesApi("school") ? useApiActions : useDemoActions;

function useDemoActions(studentId: ID) {
  return {
    add: async (v: GuardianInput) => {
      const res = addGuardian(studentId, v);
      if (!res.ok) throw new Refused(res.error);
      return { invited: res.invited, linkId: res.linkId };
    },
    remove: (linkId: ID) => removeGuardianLink(linkId),
  };
}

function useApiActions(studentId: ID) {
  const { schoolId } = useTenant();
  const client = useQueryClient();
  const headers = schoolId ? scope(schoolId) : {};
  return {
    add: async (v: GuardianInput) => {
      const { data } = await unwrap(api.POST("/v1/students/{student}/guardians", { params: { path: { student: studentId } }, headers, body: { ...nameBody(v), email: v.email.trim() || null, phone: v.phone.trim() || null, relationship: v.relationship } }));
      await refreshSchool(client, schoolId!);
      return { invited: data.account_status === "invited", linkId: data.id };
    },
    remove: async (linkId: ID) => {
      await unwrap(api.DELETE("/v1/guardian-links/{guardianLink}", { params: { path: { guardianLink: linkId } }, headers }));
      await refreshSchool(client, schoolId!);
    },
  };
}
