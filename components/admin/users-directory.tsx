"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { KeyRound, MoreHorizontal, Pencil, Plus, UserX, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/common/page-header";
import { DataTable, type Column } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { StatusBadge } from "@/components/common/status-badge";
import { UserAvatar } from "@/components/common/user-avatar";
import { UserForm } from "@/components/forms/user-form";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/lib/session";
import { fmtAgo, uid } from "@/lib/helpers";
import { SignInSlipsDialog } from "@/components/school/sign-in-slips";
import type { Student, User } from "@/lib/types";
import { COUNTRY_ADMIN_ROLE, schoolInCountry } from "@/lib/country-scope";
import { countryById } from "@/lib/data/geography";
import { usesApi } from "@/lib/api/mode";
import { ServerUsersDirectory } from "@/components/api/server-users-directory";

/** The user pages: on the server once the schools have moved there, otherwise the demo's. */
export const UsersDirectory = usesApi("schools") ? ServerUsersDirectory : DemoUsersDirectory;

const TITLES: Record<string, string> = { student: "Students", teacher: "Teachers", school_admin: "Administrators", vacation_coordinator: "Vacation Classes Coordinators", country_admin: "Country Administrators" };

function DemoUsersDirectory({ onlyRole, title, description }: { onlyRole?: string; title?: string; description?: string }) {
  const params = useSearchParams();
  const roleKey = onlyRole ?? params.get("role") ?? "";
  const users = useStore((s) => s.users);
  const roles = useStore((s) => s.roles);
  const schools = useStore((s) => s.schools);
  const studentByUser = new Map(useStore((s) => s.students).map((st) => [st.userId, st]));
  const me = useCurrentUser();
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [slipFor, setSlipFor] = useState<Student | null>(null);

  const role = roles.find((r) => r.key === roleKey);
  // A country administrator sees only the people at their own country's schools (spec section 9.2).
  const scope = me?.countryScope ?? null;
  const ownSchools = useMemo(() => schools.filter((s) => schoolInCountry(s, scope)), [schools, scope]);
  const rows = useMemo(() => {
    const own = scope ? new Set(ownSchools.map((s) => s.id)) : null;
    return users.filter((u) => (!role || u.roleId === role.id) && (!own || (!!u.schoolId && own.has(u.schoolId))));
  }, [users, role, scope, ownSchools]);
  const countryAdmins = roleKey === "country_admin";
  const placeOf = (u: User) => (u.schoolId ? schools.find((s) => s.id === u.schoolId)?.shortName ?? "—" : u.countryId ? `Platform · ${countryById(u.countryId)?.name ?? u.countryId}` : "Platform");
  const roleNames = (u: User) => roles.find((r) => r.id === u.roleId)?.name ?? "No role";

  const setStatus = (u: User, status: User["status"]) => {
    const st = useStore.getState();
    st.update("users", u.id, { status });
    st.audit({ schoolId: u.schoolId, action: status === "disabled" ? "User disabled" : "User enabled", target: u.name, category: "user" });
    toast.success(`${u.name} ${status === "disabled" ? "disabled" : "enabled"}`);
  };

  const columns: Column<User>[] = [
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
    { key: "role", header: "Role", sort: roleNames, cell: roleNames },
    countryAdmins
      ? { key: "country", header: "Country", sort: (u) => countryById(u.countryId)?.name ?? "", cell: (u) => countryById(u.countryId)?.name ?? <span className="text-muted-foreground">Not set</span> }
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
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={() => setEditing(u)}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  // A reset link needs an email; a student without one gets a new sign-in slip (spec section 10.1).
                  const record = !u.email && studentByUser.get(u.id);
                  if (record) return setSlipFor(record);
                  useStore.getState().setPassword(u.id, "password");
                  toast.success("Password reset", { description: `A reset link was sent to ${u.email}. (Prototype: password set to "password".)` });
                }}
              >
                <KeyRound /> Reset password
              </DropdownMenuItem>
              {u.status === "disabled" ? (
                <DropdownMenuItem onClick={() => setStatus(u, "active")}>
                  <UserCheck /> Enable
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem variant="destructive" disabled={u.id === me.user.id} onClick={() => setStatus(u, "disabled")}>
                  <UserX /> Disable
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title={title ?? TITLES[roleKey] ?? "All Users"}
        description={description ?? "Every account on the platform. Scope, roles and status determine what each person can see."}
        breadcrumbs={[{ label: "Users", href: "/super-admin/users" }, ...(role ? [{ label: role.name }] : [])]}
        actions={
          me?.can("users.create") && (
            <Button onClick={() => setEditing("new")}>
              <Plus /> {countryAdmins ? "Add country administrator" : "Add user"}
            </Button>
          )
        }
      />
      <DataTable
        key={roleKey}
        rows={rows}
        columns={columns}
        search={(u) => `${u.name} ${u.email ?? ""} ${u.username ?? ""} ${studentByUser.get(u.id)?.indexNumber ?? ""} ${studentByUser.get(u.id)?.studentNumber ?? ""}`}
        searchPlaceholder="Search name, email, username, student ID or index number…"
        initialSort={{ key: "name", dir: "asc" }}
        filters={[
          ...(role ? [] : [{ key: "role", label: "Roles", options: roles.map((r) => ({ value: r.id, label: r.name })), predicate: (u: User, v: string) => u.roleId === v }]),
          ...(countryAdmins ? [] : [{ key: "school", label: "Schools", options: [...(scope ? [] : [{ value: "__platform", label: "Platform" }]), ...ownSchools.filter((s) => users.some((u) => u.schoolId === s.id)).map((s) => ({ value: s.id, label: s.name }))], predicate: (u: User, v: string) => (v === "__platform" ? u.schoolId === null : u.schoolId === v) }]),
          { key: "status", label: "Statuses", options: ["active", "invited", "disabled"].map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) })), predicate: (u, v) => u.status === v },
        ]}
        toolbar={<ExportButton filename="users" header={["Name", "Email", "Platform username", "Role", "School", "Status"]} rows={() => rows.map((u) => [u.name, u.email ?? "", u.username ?? "", roleNames(u), placeOf(u), u.status])} />}
      />
      {slipFor && <SignInSlipsDialog open onOpenChange={(o) => !o && setSlipFor(null)} schoolId={slipFor.schoolId} target={{ ids: [slipFor.id] }} />}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? (countryAdmins ? "Add country administrator" : "Add user") : "Edit user"}</DialogTitle>
            <DialogDescription>New users receive an email invitation to set their password.</DialogDescription>
          </DialogHeader>
          {editing !== null && (
            <UserForm
              initial={editing === "new" ? { roleId: role?.id ?? "", status: "invited" } : editing}
              allowedRoleIds={scope ? roles.filter((r) => (role ? r.id === role.id : r.scope === "school")).map((r) => r.id) : undefined}
              allowedSchoolIds={scope ? ownSchools.map((s) => s.id) : undefined}
              onCancel={() => setEditing(null)}
              onSubmit={(v) => {
                const st = useStore.getState();
                const isCountryAdmin = v.roleId === COUNTRY_ADMIN_ROLE;
                const payload = { name: v.name, firstName: v.firstName, middleName: v.middleName, lastName: v.lastName, email: v.email || undefined, phone: v.phone, roleId: v.roleId, schoolId: v.schoolId || null, countryId: isCountryAdmin ? v.countryId : undefined, status: v.status };
                if (editing === "new") {
                  st.insert("users", { id: uid("usr"), avatarColor: "#0891b2", ...payload });
                  st.audit({ schoolId: payload.schoolId, action: isCountryAdmin ? "Country administrator added" : "User created", target: `${v.email ? `${v.name} (${v.email})` : v.name}${isCountryAdmin ? ` · ${countryById(v.countryId)?.name}` : ""}`, category: isCountryAdmin ? "rbac" : "user" });
                  toast.success("User created");
                } else {
                  const rolesChanged = editing.roleId !== v.roleId;
                  st.update("users", editing.id, payload);
                  st.audit({ schoolId: payload.schoolId, action: rolesChanged ? "Role assignment changed" : "User updated", target: v.name, category: rolesChanged ? "rbac" : "user" });
                  toast.success("User updated");
                }
                setEditing(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
