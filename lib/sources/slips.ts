"use client";

import { issueActivationCodes, type SignInSlip } from "@/lib/actions";
import { needsActivation } from "@/lib/activation";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { scope } from "@/lib/api/workspace";
import { useTenant } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { ID } from "@/lib/types";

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

export const useSlipsSource: (schoolId: ID, studentIds: ID[], signedIn: number) => SlipsSource = usesApi("school") ? useApiSource : useDemoSource;

function useDemoSource(schoolId: ID, studentIds: ID[]): SlipsSource {
  const users = useStore((s) => s.users);
  const students = useStore((s) => s.students);
  const passwords = useStore((s) => s.passwords);
  const schoolName = useStore((s) => s.schools.find((x) => x.id === schoolId)?.name ?? "");
  const userById = new Map(users.map((u) => [u.id, u]));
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

function useApiSource(schoolId: ID, studentIds: ID[], signedIn: number): SlipsSource {
  const { school } = useTenant();
  return {
    schoolName: school?.name ?? "",
    count: studentIds.length,
    already: signedIn,
    left: 0,
    canText: false,
    issue: async () => {
      const { data } = await unwrap(api.POST("/v1/sign-in-slips", { headers: scope(schoolId), body: { student_ids: studentIds } }));
      return { slips: data.slips.map((s) => ({ studentId: s.student_id, name: s.name, className: s.class, username: s.username, code: s.code })), expiresAt: data.expires_at, texted: 0 };
    },
  };
}
