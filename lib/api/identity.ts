"use client";

import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useStore } from "@/lib/store";
import type { components } from "@/lib/api/schema";
import { api, ApiError, sendScopeInAddress, unwrap } from "@/lib/api/client";
import { takeEarlyStart } from "@/lib/api/early-start";
import { API_MODE } from "@/lib/api/mode";
import { forgetPushBeforeSignOut } from "@/lib/api/push";
import { schoolKey, type ApiWorkspace, type ApiYear } from "@/lib/api/workspace";
import { askContactsAgain } from "@/lib/contact-prompt";
import { chooseWorkspace } from "@/lib/workspace-choice";
import { COUNTRIES } from "@/lib/data/geography";
import type { Role, User } from "@/lib/types";
import type { Portal } from "@/lib/session";

/** GET me (cpback BACKEND_PLAN.md section 8.1). */
export type Me = components["schemas"]["MeResource"];

export const ME_KEY = ["me"] as const;

/** GET me/start: the account with its school and years, which every page would otherwise ask for one after the other. */
export interface Start {
  me: Me;
  workspace: ApiWorkspace | null;
  years: ApiYear[] | null;
}

const refused = (status: number) => status === 401 || status === 403;

/** The answer to the request the page sent before the app had loaded; undefined when there is none to use. */
async function earlyStart(): Promise<Start | null | undefined> {
  try {
    const res = await takeEarlyStart();
    if (!res) return undefined;
    if (refused(res.status)) return null;
    return res.ok ? ((await res.json()) as { data: Start }).data : undefined;
  } catch {
    return undefined;
  }
}

async function readStart(): Promise<Start | null> {
  try {
    const early = await earlyStart();
    const start = early !== undefined ? early : (await unwrap(api.GET("/v1/me/start"))).data;
    // A server that knows this address also takes a read's school and session from its address.
    sendScopeInAddress();
    return start;
  } catch (e) {
    // Signed out, or the account or its school was closed: the server ended the session.
    if (e instanceof ApiError && refused(e.status)) {
      // Refused, not unknown (404): the server has the address, so what is read after signing in needs no permission trips either.
      sendScopeInAddress();
      return null;
    }
    // A server from before me/start, for the minutes when the two are being updated: the pages ask for the rest themselves.
    if (e instanceof ApiError && e.status === 404) return { me: (await unwrap(api.GET("/v1/me"))).data, workspace: null, years: null };
    throw e;
  }
}

/** Keeps the school and years where useApiWorkspace and useApiYears look for them. */
export function keepStart(client: QueryClient, start: Start): Me {
  const { me, workspace, years } = start;
  if (me.school_id && workspace) client.setQueryData(schoolKey(me.school_id, "workspace"), workspace);
  if (me.school_id && years) client.setQueryData(schoolKey(me.school_id, "years"), years);
  return me;
}

/** The signed-in account, or null when nobody is signed in. Refreshed when the tab comes back, so a suspended school or a changed role shows up. */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async ({ client }): Promise<Me | null> => {
      const start = await readStart();
      return start && keepStart(client, start);
    },
    staleTime: 60_000,
    enabled: API_MODE,
    retry: (count, e) => !(e instanceof ApiError && e.status < 500) && count < 2,
  });
}

export type SignInResult = { status: "signed_in"; me: Me } | { status: "two_factor"; challenge: string };

/** Step one: the sign-in name and password (cp spec section 10.1). */
export async function signIn(identifier: string, password: string, remember = false): Promise<SignInResult> {
  const { data } = await unwrap(api.POST("/v1/auth/login", { body: { identifier, password, remember } }));
  askContactsAgain();
  return data.status === "two_factor" ? { status: "two_factor", challenge: data.challenge } : { status: "signed_in", me: data.me };
}

/** Step two, for accounts with two-step sign-in: a code from the authenticator app, or a recovery code. */
export async function answerChallenge(challenge: string, answer: { code?: string; recoveryCode?: string }): Promise<Me> {
  const body = answer.recoveryCode ? { challenge, recovery_code: answer.recoveryCode } : { challenge, code: answer.code ?? "" };
  return (await unwrap(api.POST("/v1/auth/two-factor-challenge", { body }))).data.me;
}

export async function signOut(client: QueryClient): Promise<void> {
  try {
    // While still signed in: this browser stops taking this person's push notifications.
    await forgetPushBeforeSignOut();
    await unwrap(api.POST("/v1/auth/logout"));
  } finally {
    // The next person to sign in here doesn't start inside the school this one had open.
    useStore.getState().setActingSchool(null);
    chooseWorkspace(null);
    client.setQueryData(ME_KEY, null);
    client.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] });
  }
}

export async function forgotPassword(email: string): Promise<string> {
  return (await unwrap(api.POST("/v1/auth/forgot-password", { body: { email } }))).data.message;
}

export async function resetPassword(input: { email: string; token: string; password: string }): Promise<string> {
  return (await unwrap(api.POST("/v1/auth/reset-password", { body: { ...input, password_confirmation: input.password } }))).data.message;
}

/** Two-step set-up: a new secret for the authenticator app, then the first code turns it on. */
export async function startTwoFactor(password: string) {
  return (await unwrap(api.POST("/v1/me/two-factor", { body: { password } }))).data;
}

export async function confirmTwoFactor(code: string): Promise<string[]> {
  return (await unwrap(api.POST("/v1/me/two-factor/confirm", { body: { code } }))).data.recovery_codes;
}

/** Keeps a just-signed-in account so the app doesn't ask the server again. */
export function useRememberMe() {
  const client = useQueryClient();
  return (me: Me | null) => client.setQueryData(ME_KEY, me);
}

const BUILT_IN: readonly string[] = ["super_admin", "country_admin", "school_admin", "vacation_coordinator", "teacher", "student", "guardian"];

/**
 * The account in the shape the rest of cp uses (lib/session.ts CurrentUser).
 * A Country Administrator's country becomes cp's own country id ("gh"), so
 * the pages' geography keeps working.
 */
export function currentUserFrom(me: Me) {
  const role: Role = {
    id: me.role.id,
    key: me.role.key,
    name: me.role.name,
    description: "",
    system: BUILT_IN.includes(me.role.key),
    scope: me.role.scope === "platform" ? "platform" : "school",
    permissions: me.permissions,
  };
  const countryScope = me.country_scope ? me.country_scope.code.toLowerCase() : null;
  const user: User = {
    id: me.id,
    name: me.name,
    firstName: me.first_name,
    middleName: me.middle_name ?? undefined,
    lastName: me.last_name,
    email: me.email ?? undefined,
    username: me.username,
    phone: me.phone ?? undefined,
    roleId: role.id,
    schoolId: me.school_id,
    countryId: countryScope ?? undefined,
    status: "active",
    avatarColor: me.avatar_color,
    avatarUrl: me.avatar_url ?? undefined,
    emailNotifications: me.email_notifications,
  };
  const permissions = new Set(me.permissions);
  return {
    user,
    roles: [role],
    permissions,
    portal: me.portal as Portal,
    countryScope,
    can: (perm: string | string[]) => (Array.isArray(perm) ? perm.some((p) => permissions.has(p)) : permissions.has(perm)),
    twoFactor: me.two_factor,
    // A student or teacher works in each; anyone else, in their own school alone.
    workspaces: (me.portal === "student" || me.portal === "teacher" ? me.workspaces : []).map((w) => ({
      id: w.id,
      kind: w.kind as "school" | "vacation",
      name: w.name,
      logoColor: w.logo_color,
      countryId: COUNTRIES.find((c) => c.code === w.country)?.id ?? w.country.toLowerCase(),
      regionId: "",
    })),
  };
}
