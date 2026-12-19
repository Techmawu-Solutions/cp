"use client";

import { useState } from "react";
import { DataTable, type Column, type Filter, type TableQuery } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { StatusBadge, type Tone } from "@/components/common/status-badge";
import { PageLoading } from "@/components/api/load-state";
import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";
import { usesApi } from "@/lib/api/mode";
import { useApiSchools } from "@/lib/api/schools";
import { useServerAuditLogs } from "@/lib/api/audit-logs";
import { fmtDateTime } from "@/lib/helpers";
import type { AuditLog } from "@/lib/types";

const CATEGORY_TONE: Record<AuditLog["category"], Tone> = { school: "blue", user: "violet", academic: "green", rbac: "red", lms: "blue", assessment: "amber", live: "red", system: "gray" };

const FILTERS: Filter<AuditLog>[] = [
  { key: "cat", label: "Categories", options: Object.keys(CATEGORY_TONE).map((c) => ({ value: c, label: c === "rbac" ? "Access control" : c[0]!.toUpperCase() + c.slice(1) })), predicate: (l, v) => l.category === v },
  {
    key: "range",
    label: "Time",
    options: [
      { value: "1", label: "Last 24 hours" },
      { value: "7", label: "Last 7 days" },
      { value: "30", label: "Last 30 days" },
    ],
    predicate: (l, v) => Date.now() - Date.parse(l.at) < Number(v) * 86_400_000,
  },
];

function columns(showSchool: boolean | undefined, school: (id: string | null) => string, sortable: boolean): Column<AuditLog>[] {
  return [
    { key: "at", header: "Time", ...(sortable ? { sort: (l: AuditLog) => l.at } : {}), cell: (l) => <span className="whitespace-nowrap tabular-nums">{fmtDateTime(l.at)}</span> },
    { key: "actor", header: "Actor", ...(sortable ? { sort: (l: AuditLog) => l.actorName } : {}), cell: (l) => l.actorName },
    { key: "action", header: "Action", ...(sortable ? { sort: (l: AuditLog) => l.action } : {}), cell: (l) => <span className="font-medium">{l.action}</span> },
    { key: "target", header: "Target", cell: (l) => <span className="text-muted-foreground">{l.target}</span> },
    ...(showSchool ? [{ key: "school", header: "School", ...(sortable ? { sort: (l: AuditLog) => school(l.schoolId) } : {}), cell: (l: AuditLog) => school(l.schoolId) }] : []),
    {
      key: "cat",
      header: "Category",
      cell: (l) => (
        <StatusBadge tone={CATEGORY_TONE[l.category]} dot={false}>
          {l.category === "rbac" ? "Access control" : l.category}
        </StatusBadge>
      ),
    },
  ];
}

const exportRows = (logs: AuditLog[], school: (id: string | null) => string) => logs.map((l) => [l.at, l.actorName, l.action, l.target, school(l.schoolId), l.category]);
const EXPORT_HEADER = ["Time", "Actor", "Action", "Target", "School", "Category"];

/** Audit trail (spec section 50). The platform's pages and a school's each move to the server with their area. */
export function AuditLogTable({ logs, showSchool }: { logs: AuditLog[]; showSchool?: boolean }) {
  if (showSchool ? usesApi("schools") : usesApi("school")) return <ServerAuditLogTable showSchool={showSchool} />;
  return <DemoAuditLogTable logs={logs} showSchool={showSchool} />;
}

function DemoAuditLogTable({ logs, showSchool }: { logs: AuditLog[]; showSchool?: boolean }) {
  const schools = useStore((s) => s.schools);
  const school = (id: string | null) => (id ? (schools.find((s) => s.id === id)?.shortName ?? "—") : "Platform");
  return (
    <DataTable
      rows={logs}
      pageSize={25}
      search={(l) => `${l.actorName} ${l.action} ${l.target}`}
      searchPlaceholder="Search actor, action or target…"
      initialSort={{ key: "at", dir: "desc" }}
      filters={FILTERS}
      toolbar={<ExportButton filename="audit-log" header={EXPORT_HEADER} rows={() => exportRows(logs, school)} />}
      dense
      columns={columns(showSchool, school, true)}
    />
  );
}

/** Newest first, searched and filtered on the server, 50 entries at a time; the export takes the entries shown. */
function ServerAuditLogTable({ showSchool }: { showSchool?: boolean }) {
  const [query, setQuery] = useState<TableQuery>({ search: "", filters: {}, sort: null, page: 0 });
  const { state, rows, more, loadingMore } = useServerAuditLogs(query);
  const schools = useApiSchools(!!showSchool);
  const school = (id: string | null) => (id ? (schools.data?.find((s) => s.id === id)?.shortName ?? "—") : "Platform");
  const filters: Filter<AuditLog>[] = showSchool ? [...FILTERS, { key: "school", label: "Schools", options: (schools.data ?? []).map((s) => ({ value: s.id, label: s.shortName })), predicate: () => true }] : FILTERS;
  const filtered = !!query.search.trim() || Object.values(query.filters).some((v) => v && v !== "__all");
  if (state.pending || (state.error && !rows.length)) return <PageLoading state={state} />;
  return (
    <div className="space-y-4">
      <DataTable
        rows={rows}
        remote={{ total: rows.length, query, onQuery: setQuery, sortable: [] }}
        pageSize={Number.MAX_SAFE_INTEGER}
        search={(l) => l.action}
        searchPlaceholder="Search actor, action or target…"
        filters={filters}
        toolbar={<ExportButton filename="audit-log" header={EXPORT_HEADER} rows={() => exportRows(rows, school)} />}
        emptyTitle={filtered ? "Nothing recorded" : "Nothing recorded yet"}
        emptyDescription={filtered ? "Nothing matches these filters." : undefined}
        dense
        columns={columns(showSchool, school, false)}
      />
      {more && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={more} disabled={loadingMore}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}
