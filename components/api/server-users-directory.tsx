"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { KeyRound, MoreHorizontal, Pencil, Plus, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/common/page-header";
import { DataTable, type Column, type TableQuery } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { UserAvatar } from "@/components/common/user-avatar";
import { PageLoading } from "@/components/api/load-state";
import { UserForm } from "@/components/forms/user-form";
import { USERS_PAGE, USER_SORTS, usePlatformUsers, type PlatformUserRow } from "@/lib/api/platform-users";
import { ApiError } from "@/lib/api/client";
import { countryById } from "@/lib/data/geography";
import { useCurrentUser } from "@/lib/session";
import { fmtAgo } from "@/lib/helpers";

const TITLES: Record<string, string> = { student: "Students", teacher: "Teachers", school_admin: "Administrators", vacation_coordinator: "Vacation Classes Coordinators", country_admin: "Country Administrators" };

const problem = (e: unknown) => toast.error(e instanceof ApiError ? e.message : "Something went wrong. Try again.");

/**
 * All Users, Administrators and Country Administrators on the server (spec
 * section 9.2): a page at a time, searched and sorted there. Students,
 * teachers and parents are added on their school's pages, with their records.
 */
export function ServerUsersDirectory({ onlyRole, title, description }: { onlyRole?: string; title?: string; description?: string }) {
  const params = useSearchParams();
  const roleKey = onlyRole ?? params.get("role") ?? "";
  const me = useCurrentUser();
  const [query, setQuery] = useState<TableQuery>({ search: "", filters: {}, sort: { key: "name", dir: "asc" }, page: 0 });
  const users = usePlatformUsers(query, roleKey || undefined);
  const [editing, setEditing] = useState<PlatformUserRow | "new" | null>(null);
  const role = users.options.roles.find((r) => r.key === users.roleKey);
  const countryAdmins = users.roleKey === "country_admin";
  const placeOf = (u: PlatformUserRow) => u.schoolName ?? (u.countryId ? `Platform · ${countryById(u.countryId)?.name ?? ""}` : "Platform");

  const columns: Column<PlatformUserRow>[] = [
    {
      key: "name",
      header: "User",
      sort: (u) => u.name,
      cell: (u) => (
        <div className="flex items-center gap-3">
          <UserAvatar name={u.name} color={u.avatarColor} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium">{u.name}</p>
            <p className="truncate text-xs text-muted-foreground">{u.email ?? "No email"}</p>
            {u.username && <p className="truncate tabular-nums text-[11px] text-muted-foreground">{u.username}</p>}
          </div>
        </div>
      ),
    },
    { key: "role", header: "Role", sort: (u) => u.roleName, cell: (u) => u.roleName },
    countryAdmins
      ? { key: "country", header: "Country", cell: (u) => (u.countryId ? countryById(u.countryId)?.name : null) ?? <span className="text-muted-foreground">Not set</span> }
      : { key: "school", header: "School", sort: placeOf, cell: placeOf },
    { key: "status", header: "Status", sort: (u) => u.status, cell: (u) => <StatusBadge status={u.status} /> },
    { key: "last", header: "Last active", sort: (u) => u.lastActive ?? "", cell: (u) => (u.lastActive ? fmtAgo(u.lastActive) : <span className="text-muted-foreground">Never</span>), className: "whitespace-nowrap" },
    {
      key: "actions",
      header: "",
      className: "w-10",
      cell: (u) =>
        me?.can("users.update") && (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Actions" onClick={(e) => e.stopPropagation()} />}>
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => setEditing(u)}>
                <Pencil /> Edit
              </DropdownMenuItem>
              {u.email && u.status !== "disabled" && (
                <DropdownMenuItem onClick={() => users.sendLink(u.id).then(() => toast.success(u.status === "invited" ? "Invitation sent again" : "Password reset link sent", { description: u.email }), problem)}>
                  <KeyRound /> {u.status === "invited" ? "Send invitation again" : "Send password reset link"}
                </DropdownMenuItem>
              )}
              {u.status === "disabled" ? (
                <DropdownMenuItem onClick={() => users.setEnabled(u.id, true).then(() => toast.success(`${u.name} enabled`), problem)}>
                  <UserCheck /> Enable
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem variant="destructive" disabled={u.id === me.user.id} onClick={() => users.setEnabled(u.id, false).then(() => toast.success(`${u.name} disabled`), problem)}>
                  <UserX /> Disable
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
    },
  ];

  const pickable = editing && editing !== "new" && !users.assignable.includes(editing.roleId) ? [editing.roleId] : users.assignable.filter((id) => !role || id === role.id);

  return (
    <>
      <PageHeader
        title={title ?? TITLES[users.roleKey ?? ""] ?? role?.name ?? "All Users"}
        description={description ?? "Every account on the platform. Scope, roles and status determine what each person can see."}
        breadcrumbs={[{ label: "Users", href: "/super-admin/users" }, ...(role ? [{ label: role.name }] : [])]}
        actions={
          me?.can("users.create") &&
          (!role || users.assignable.includes(role.id)) && (
            <Button onClick={() => setEditing("new")}>
              <Plus /> {countryAdmins ? "Add country administrator" : "Add user"}
            </Button>
          )
        }
      />
      {users.state.pending || users.state.error ? (
        <PageLoading state={users.state} />
      ) : (
        <DataTable
          key={roleKey}
          rows={users.rows}
          columns={columns}
          remote={{ total: users.total, query, onQuery: setQuery, sortable: USER_SORTS }}
          pageSize={USERS_PAGE}
          search={(u) => `${u.name} ${u.email ?? ""} ${u.username ?? ""}`}
          searchPlaceholder="Search name, email, username, student ID or index number…"
          filters={[
            ...(roleKey ? [] : [{ key: "role", label: "Roles", options: users.roleFilter, predicate: () => true }]),
            ...(countryAdmins ? [] : [{ key: "school", label: "Schools", options: users.schoolFilter, predicate: () => true }]),
            { key: "status", label: "Statuses", options: ["active", "invited", "disabled"].map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) })), predicate: () => true },
          ]}
        />
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? (countryAdmins ? "Add country administrator" : "Add user") : "Edit user"}</DialogTitle>
            <DialogDescription>{editing === "new" ? "New users receive an email invitation to set their password." : "Students, teachers and parents keep their role and school here: change those on their school's pages."}</DialogDescription>
          </DialogHeader>
          {editing !== null && (
            <UserForm
              initial={editing === "new" ? { roleId: role?.id ?? "", status: "invited" } : editing}
              options={users.options}
              allowedRoleIds={pickable}
              hideStatus
              onCancel={() => setEditing(null)}
              onSubmit={async (v) => {
                const problems = await users.save(editing === "new" ? null : editing.id, v).catch((e: unknown) => (problem(e), {}));
                if (problems === undefined) {
                  toast.success(editing === "new" ? "User created" : "User updated", editing === "new" ? { description: `An invitation was sent to ${v.email}.` } : undefined);
                  setEditing(null);
                }
                return problems;
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
