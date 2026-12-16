"use client";

import { useMemo } from "react";
import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { AuditLogTable } from "@/components/admin/audit-log-table";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/lib/session";
import { logsInCountry } from "@/lib/country-scope";
import { countryById } from "@/lib/data/geography";

export default function AuditLogsPage() {
  const all = useStore((s) => s.auditLogs);
  const schools = useStore((s) => s.schools);
  const me = useCurrentUser();
  // A country administrator sees their own country's schools and their own actions (spec section 9.2).
  const scope = me?.countryScope ?? null;
  const logs = useMemo(() => (me ? logsInCountry(all, schools, scope, me.user.id) : []), [all, schools, scope, me]);
  return (
    <RequirePermission perm="users.update">
      <PageHeader title="Audit Logs" description={scope ? `A tamper-evident record of who did what at the schools in ${countryById(scope)?.name}, and of your own changes.` : "A tamper-evident record of who did what, across every school and the platform."} breadcrumbs={[{ label: "System" }, { label: "Audit Logs" }]} />
      <AuditLogTable logs={logs} showSchool />
    </RequirePermission>
  );
}
