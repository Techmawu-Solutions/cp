"use client";

import { issueActivationCodes, issueGuardianCode, type SignInSlip } from "@/lib/actions";
import { needsActivation } from "@/lib/activation";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { scope, useApiWorkspace } from "@/lib/api/workspace";
import { useStore } from "@/lib/store";
import type { ID } from "@/lib/types";

/** Who the slips are for: the students chosen; one parent, by their link to a student; or, on the server, everyone still waiting or those one import added. */
export type SlipTarget = { ids: ID[] } | { parent: ID } | { waiting: true; count: number } | { taskId: ID; count: number };

export const slipCount = (t: SlipTarget) => ("ids" in t ? t.ids.length : "parent" in t ? 1 : t.count);

export interface IssuedSlips {
  slips: SignInSlip[];
  expiresAt: string;
  /** Guardians the code was also texted to. */
  texted: number;
}

/** Sign-in slips for the students chosen (spec section 10.1). */
export interface SlipsSource {
  schoolName: string;
  /** Who gets a slip, as far as is known before they're made. */
  count: number;
  /** How many of them can already sign in. */
  already: number;
  /** Left out because their account is closed. */
  left: number;
  /** Texting codes to guardians needs the SMS service, which isn't on the server yet. */
  canText: boolean;
  issue: (sms: boolean, activateUrl: string) => Promise<IssuedSlips>;
}

export const useSlipsSource: (schoolId: ID, target: SlipTarget, signedIn: number) => SlipsSource = usesApi("school") ? useApiSource : useDemoSource;

function useDemoSource(schoolId: ID, target: SlipTarget, signedIn: number): SlipsSource {
  const studentIds = "ids" in target ? target.ids : [];
  const users = useStore((s) => s.users);
  const students = useStore((s) => s.students);
  const passwords = useStore((s) => s.passwords);
  const schoolName = useStore((s) => s.schools.find((x) => x.id === schoolId)?.name ?? "");
  const userById = new Map(users.map((u) => [u.id, u]));
  if ("parent" in target) return { schoolName, count: 1, already: signedIn, left: 0, canText: true, issue: async (sms, activateUrl) => issueGuardianCode(target.parent, { sms, activateUrl }) };
  const ids = new Set(studentIds);
  const chosen = students.filter((s) => ids.has(s.id) && s.status === "active" && userById.get(s.userId)?.status !== "disabled");
  return {
    schoolName,
    count: chosen.length,
    already: chosen.filter((s) => !needsActivation(userById.get(s.userId), passwords)).length,
    left: studentIds.length - chosen.length,
    canText: true,
    issue: async (sms, activateUrl) => issueActivationCodes(schoolId, chosen.map((s) => s.id), { sms, activateUrl }),
  };
}

function useApiSource(schoolId: ID, target: SlipTarget, signedIn: number): SlipsSource {
  const school = useApiWorkspace(schoolId).data;
  return {
    schoolName: school?.name ?? "",
    count: slipCount(target),
    already: signedIn,
    left: 0,
    // The server texts through the school's country's SMS partner (cpback sms_providers).
    canText: true,
    issue: async (sms) => {
      if ("parent" in target) {
        const { data: s } = await unwrap(api.POST("/v1/guardian-links/{guardianLink}/sign-in-slip", { params: { path: { guardianLink: target.parent } }, headers: scope(schoolId), body: { sms } }));
        return { slips: [{ studentId: s.student_id, name: s.name, className: "", parentOf: s.parent_of, username: s.username, code: s.code, reset: s.reset, expiresAt: s.expires_at }], expiresAt: s.expires_at, texted: s.texted };
      }
      const which = "ids" in target ? { student_ids: target.ids } : "taskId" in target ? { task_id: target.taskId } : { waiting: true as const };
      const { data } = await unwrap(api.POST("/v1/sign-in-slips", { headers: scope(schoolId), body: { ...which, sms } }));
      return { slips: data.slips.map((s) => ({ studentId: s.student_id, name: s.name, className: s.class, username: s.username, code: s.code, reset: s.reset, expiresAt: s.expires_at })), expiresAt: data.expires_at, texted: data.texted };
    },
  };
}
