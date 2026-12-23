"use client";

import { useMemo } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { useApiCountries, useApiSchools } from "@/lib/api/schools";
import { useServerVacationClasses } from "@/lib/api/vacation-classes";
import { useCurrentUser } from "@/lib/session";
import { retryUnlessRefused } from "@/lib/api/workspace";
import { COUNTRIES } from "@/lib/data/geography";
import type { TableQuery } from "@/components/tables/data-table";
import type { UserFormOptions, UserValues } from "@/components/forms/user-form";
import type { User } from "@/lib/types";

/**
 * The Super Administrator's user pages on the server (spec section 9.2;
 * cpback GET platform/users): every account a page at a time, searched,
 * filtered and sorted there, with the roles, schools and countries the
 * viewer may pick from.
 */

type Paths = import("@/lib/api/schema").paths;
type ApiUser = Paths["/v1/platform/users"]["get"]["responses"][200]["content"]["application/json"]["data"][number];
export type PlatformUserRow = User & { roleName: string; schoolName: string | null };

export const USERS_PAGE = 50;
const SORT: Record<string, string> = { name: "name", role: "role", school: "school", status: "status", last: "last_active" };
export const USER_SORTS = Object.keys(SORT);

const KEY = ["platform", "users"] as const;

/** `onlyRole` is a role's key, or its id (the Roles page links with ids). */
export function usePlatformUsers(query: TableQuery, onlyRole: string | undefined) {
  const client = useQueryClient();
  const countries = useApiCountries();
  const schools = useApiSchools();
  // Each country's Vacation Classes, for adding coordinators; only the Super Administrator adds them.
  const me = useCurrentUser();
  const vacation = useServerVacationClasses(!me?.countryScope).query;
  const roles = useQuery({
    queryKey: [...KEY, "roles"],
    queryFn: async () => (await unwrap(api.GET("/v1/platform/users/roles"))).data,
    staleTime: 5 * 60_000,
    retry: retryUnlessRefused,
    enabled: usesApi("schools"),
  });
  const roleKey = (onlyRole && roles.data?.find((r) => r.id === onlyRole)?.key) || onlyRole;
  const picked = (key: string) => (query.filters[key] && query.filters[key] !== "__all" ? query.filters[key] : undefined);
  const sort = SORT[query.sort?.key ?? ""];
  const asked = {
    ...(query.search.trim() ? { q: query.search.trim() } : {}),
    ...((roleKey ?? picked("role")) ? { role: roleKey ?? picked("role") } : {}),
    ...(picked("school") ? { school_id: picked("school") } : {}),
    ...(picked("status") ? { status: picked("status") as "active" | "invited" | "disabled" } : {}),
    ...(sort ? { sort: (query.sort!.dir === "desc" ? `-${sort}` : sort) as "name" } : {}),
  };
  const list = useQuery({
    queryKey: [...KEY, "list", JSON.stringify(asked), query.page],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/platform/users", { params: { query: { ...asked, page: query.page + 1, per_page: USERS_PAGE } }, signal })),
    placeholderData: keepPreviousData,
    retry: retryUnlessRefused,
    // A role named by its id waits for the roles, to ask by its key.
    enabled: usesApi("schools") && (!onlyRole || !!roles.data),
  });

  // cp's own country ids, by code, both ways.
  const cpCountry = useMemo(() => new Map((countries.data ?? []).map((c) => [c.id, COUNTRIES.find((x) => x.code === c.code)?.id ?? c.code.toLowerCase()])), [countries.data]);
  const apiCountry = useMemo(() => new Map([...cpCountry].map(([api, cp]) => [cp, api])), [cpCountry]);

  const rows = useMemo(
    () =>
      (list.data?.data ?? []).map((u: ApiUser): PlatformUserRow => ({
        id: u.id,
        name: u.name,
        firstName: u.first_name,
        middleName: u.middle_name ?? "",
        lastName: u.last_name,
        email: u.email ?? undefined,
        username: u.username,
        phone: u.phone ?? undefined,
        roleId: u.role.id,
        schoolId: u.school?.id ?? null,
        countryId: u.country_id ? cpCountry.get(u.country_id) : undefined,
        status: u.status as User["status"],
        lastActive: u.last_active_at ?? undefined,
        avatarColor: u.avatar_color,
        roleName: u.role.name,
        schoolName: u.school?.short_name ?? null,
      })),
    [list.data, cpCountry],
  );

  const options: UserFormOptions = useMemo(
    () => ({
      roles: (roles.data ?? []).map((r) => ({ id: r.id, key: r.key as User["roleId"], name: r.name, scope: r.scope as "platform" | "school" })),
      schools: (schools.data ?? []).filter((s) => s.status !== "archived").map((s) => ({ id: s.id, name: s.name })),
      countries: (countries.data ?? []).map((c) => ({ value: cpCountry.get(c.id)!, label: c.name })),
      vacations: (vacation.data ?? []).flatMap((r) => (r.workspace ? [{ id: r.workspace.id, label: r.country.name }] : [])),
    }),
    [roles.data, schools.data, countries.data, cpCountry, vacation.data],
  );
  const assignable = useMemo(() => (roles.data ?? []).filter((r) => r.assignable).map((r) => r.id), [roles.data]);

  const refresh = () => client.invalidateQueries({ queryKey: KEY });
  const body = (v: UserValues) => ({
    first_name: v.firstName,
    middle_name: v.middleName || null,
    last_name: v.lastName,
    email: v.email,
    phone: v.phone || null,
    role_id: v.roleId,
    school_id: v.schoolId || null,
    country_id: v.countryId ? (apiCountry.get(v.countryId) ?? null) : null,
  });
  const save = useMutation({
    mutationFn: async ({ id, values }: { id: string | null; values: UserValues }) =>
      id === null ? unwrap(api.POST("/v1/platform/users", { body: body(values) })) : unwrap(api.PATCH("/v1/platform/users/{user}", { params: { path: { user: id } }, body: body(values) })),
    onSuccess: refresh,
  });
  const status = useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) => unwrap(api.PUT("/v1/platform/users/{user}/status", { params: { path: { user: id } }, body: { enabled } })),
    onSuccess: refresh,
  });
  const link = useMutation({
    mutationFn: async (id: string) => unwrap(api.POST("/v1/platform/users/{user}/password-link", { params: { path: { user: id } } })),
  });

  return {
    roleKey,
    state: { pending: list.isPending || roles.isPending, error: (list.data ? null : list.error) ?? (roles.data ? null : roles.error), retry: () => void Promise.all([list.refetch(), roles.refetch()]) },
    rows,
    total: list.data?.meta.total ?? 0,
    options,
    assignable,
    roleFilter: (roles.data ?? []).map((r) => ({ value: r.key, label: r.name })),
    schoolFilter: [{ value: "platform", label: "Platform" }, ...options.schools.map((s) => ({ value: s.id, label: s.name }))],
    /** Saves; answers with the server's field messages when it refuses. */
    save: async (id: string | null, values: UserValues): Promise<Partial<Record<keyof UserValues, string>> | undefined> => {
      try {
        await save.mutateAsync({ id, values });
        return undefined;
      } catch (e) {
        if (!(e instanceof ApiError)) throw e;
        const fields = e.fieldErrors();
        const map: Record<string, keyof UserValues> = { first_name: "firstName", middle_name: "middleName", last_name: "lastName", email: "email", phone: "phone", role_id: "roleId", school_id: "schoolId", country_id: "countryId" };
        const out: Partial<Record<keyof UserValues, string>> = {};
        for (const [k, m] of Object.entries(fields)) if (map[k]) out[map[k]] = m;
        if (!Object.keys(out).length) throw e;
        return out;
      }
    },
    setEnabled: (id: string, enabled: boolean) => status.mutateAsync({ id, enabled }),
    sendLink: (id: string) => link.mutateAsync(id),
  };
}
