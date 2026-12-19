"use client";

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused } from "@/lib/api/workspace";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/helpers";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import type { ID, Role } from "@/lib/types";

/**
 * Roles and their permissions (spec section 9; cpback GET roles): Access
 * Control's Roles and Permissions pages. On the server, saved permissions
 * take effect on the people's next request.
 */
export interface RoleDetails {
  name: string;
  description: string;
  scope: Role["scope"];
  /** A new role starts with this role's permissions. */
  copyFrom?: ID;
}

export interface RolesSource {
  state: LoadState;
  roles: Role[];
  usersWith: (role: Role) => number;
  /** Answers with the new role's id. */
  create: (d: RoleDetails) => Promise<ID>;
  update: (role: Role, d: RoleDetails) => Promise<void>;
  remove: (role: Role) => Promise<void>;
  savePermissions: (role: Role, keys: string[]) => Promise<void>;
}

export const useRoles: () => RolesSource = usesApi("schools") ? useApiSource : useDemoSource;

function useDemoSource(): RolesSource {
  const roles = useStore((s) => s.roles);
  const users = useStore((s) => s.users);
  const counts = useMemo(() => users.reduce((m, u) => m.set(u.roleId, (m.get(u.roleId) ?? 0) + 1), new Map<ID, number>()), [users]);
  return {
    state: READY,
    roles,
    usersWith: (r) => counts.get(r.id) ?? 0,
    create: async (d) => {
      const st = useStore.getState();
      const id = uid("role");
      const permissions = roles.find((r) => r.id === d.copyFrom)?.permissions ?? [];
      st.insert("roles", { id, key: d.name.toLowerCase().replace(/[^a-z]+/g, "_"), system: false, name: d.name, description: d.description, scope: d.scope, permissions: [...permissions] });
      st.audit({ schoolId: null, action: "Role created", target: d.name, category: "rbac" });
      return id;
    },
    update: async (role, d) => {
      const st = useStore.getState();
      st.update("roles", role.id, role.system ? { description: d.description } : { name: d.name, description: d.description, scope: d.scope });
      st.audit({ schoolId: null, action: "Role updated", target: d.name, category: "rbac" });
    },
    remove: async (role) => {
      const st = useStore.getState();
      st.remove("roles", role.id);
      st.audit({ schoolId: null, action: "Role deleted", target: role.name, category: "rbac" });
    },
    savePermissions: async (role, keys) => {
      const added = keys.filter((p) => !role.permissions.includes(p));
      const removed = role.permissions.filter((p) => !keys.includes(p));
      const st = useStore.getState();
      st.update("roles", role.id, { permissions: keys });
      st.audit({ schoolId: null, action: "Permission modified", target: `${role.name}: +${added.length} / −${removed.length}`, category: "rbac" });
    },
  };
}

const KEY = ["roles"] as const;

function useApiSource(): RolesSource {
  const client = useQueryClient();
  const list = useQuery({
    queryKey: KEY,
    queryFn: async () => (await unwrap(api.GET("/v1/roles"))).data,
    retry: retryUnlessRefused,
  });
  const roles = useMemo(
    () =>
      (list.data ?? []).map((r): Role & { usersCount: number } => ({
        id: r.id,
        key: r.key as Role["key"],
        name: r.name,
        description: r.description ?? "",
        system: r.built_in,
        scope: r.scope as Role["scope"],
        permissions: (r.permissions as string[] | undefined) ?? [],
        usersCount: (r.users_count as number | undefined) ?? 0,
      })),
    [list.data],
  );
  const done = () => client.invalidateQueries({ queryKey: KEY }).then(() => client.invalidateQueries({ queryKey: ["platform", "users"] }));
  const keys = useMutation({
    mutationFn: async ({ id, permissions }: { id: ID; permissions: string[] }) => unwrap(api.PUT("/v1/roles/{role}/permissions", { params: { path: { role: id } }, body: { permissions } })),
  });
  return {
    state: loadState(true, list),
    roles,
    usersWith: (r) => (r as Role & { usersCount?: number }).usersCount ?? 0,
    create: async (d) => {
      const made = (await unwrap(api.POST("/v1/roles", { body: { name: d.name, description: d.description || null, scope: d.scope } }))).data;
      const from = roles.find((r) => r.id === d.copyFrom);
      if (from?.permissions.length) await keys.mutateAsync({ id: made.id, permissions: from.permissions });
      await done();
      return made.id;
    },
    update: async (role, d) => {
      // A role's scope never changes, and a built-in role keeps its name; the generated type follows POST's rules (one request class).
      const body = role.system ? { description: d.description || null } : { name: d.name, description: d.description || null };
      await unwrap(api.PATCH("/v1/roles/{role}", { params: { path: { role: role.id } }, body: body as never }));
      await done();
    },
    remove: async (role) => {
      await unwrap(api.DELETE("/v1/roles/{role}", { params: { path: { role: role.id } } }));
      await done();
    },
    savePermissions: async (role, permissions) => {
      await keys.mutateAsync({ id: role.id, permissions });
      await done();
    },
  };
}
