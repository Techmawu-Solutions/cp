"use client";

import { useState } from "react";
import { DataTable, type Column, type Filter, type TableQuery } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { UrlTabs } from "@/components/common/url-tabs";
import { PageLoading } from "@/components/api/load-state";
import { useApiSchools } from "@/lib/api/schools";
import { ACADEMIC_SORTS, OVERVIEW_PAGE, usePlatformAcademic, type AcademicKind, type ClassRow, type ProgrammeRow, type SessionRow, type SubjectRow } from "@/lib/api/platform-overview";
import { loadState } from "@/lib/sources/load";
import { fmtDate } from "@/lib/helpers";

/** Every school's academic structure on the server (spec section 11), read-only, a page at a time. */
export function ServerPlatformAcademic() {
  return (
    <UrlTabs
      tabs={[
        { value: "sessions", label: "Academic Sessions" },
        { value: "programmes", label: "Programmes" },
        { value: "classes", label: "Classes" },
        { value: "subjects", label: "Subjects" },
      ]}
    >
      {(tab) => <Tab key={tab} kind={(["sessions", "programmes", "classes", "subjects"] as const).find((k) => k === tab) ?? "sessions"} />}
    </UrlTabs>
  );
}

type Row = SessionRow | ProgrammeRow | ClassRow | SubjectRow;

const ACTIVE: Filter<Row> = { key: "active", label: "Sessions", options: [{ value: "active", label: "Active session only" }], predicate: () => true };
const STATUS: Filter<Row> = { key: "status", label: "Statuses", options: ["active", "upcoming", "closed"].map((s) => ({ value: s, label: s })), predicate: () => true };

const school: Column<Row> = { key: "school", header: "School", sort: (r) => r.school.name, cell: (r) => <span title={r.school.name}>{r.school.short_name}</span> };
const session: Column<Row> = { key: "session", header: "Session", cell: (r) => ("session" in r ? r.session : "") };

const COLUMNS: Record<AcademicKind, Column<Row>[]> = {
  sessions: [
    { key: "school", header: "School", sort: (r) => r.school.name, cell: (r) => r.school.name },
    { key: "year", header: "Academic year", cell: (r) => (r as SessionRow).year },
    { key: "name", header: "Session", sort: (r) => (r as SessionRow).name, cell: (r) => (r as SessionRow).name },
    { key: "start", header: "Dates", sort: (r) => (r as SessionRow).start_date, cell: (r) => `${fmtDate((r as SessionRow).start_date)} – ${fmtDate((r as SessionRow).end_date)}` },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={(r as SessionRow).status} /> },
  ],
  programmes: [
    {
      key: "name",
      header: "Programme",
      sort: (r) => (r as ProgrammeRow).name,
      cell: (r) => (
        <div>
          <p className="font-medium">{(r as ProgrammeRow).name}</p>
          <p className="text-xs text-muted-foreground">{(r as ProgrammeRow).code}</p>
        </div>
      ),
    },
    school,
    session,
    { key: "classes", header: "Classes", sort: (r) => (r as ProgrammeRow).classes, cell: (r) => (r as ProgrammeRow).classes, className: "tabular-nums" },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={(r as ProgrammeRow).status} /> },
  ],
  classes: [
    { key: "name", header: "Class", sort: (r) => (r as ClassRow).name, cell: (r) => <span className="font-medium">{(r as ClassRow).name}</span> },
    { key: "prog", header: "Programme", cell: (r) => (r as ClassRow).programme },
    school,
    session,
    { key: "students", header: "Students", sort: (r) => (r as ClassRow).students, cell: (r) => `${(r as ClassRow).students} / ${(r as ClassRow).capacity}`, className: "tabular-nums" },
  ],
  subjects: [
    {
      key: "name",
      header: "Subject",
      sort: (r) => (r as SubjectRow).name,
      cell: (r) => (
        <span className="flex items-center gap-2 font-medium">
          <span className="size-2.5 rounded-full" style={{ background: (r as SubjectRow).color }} />
          {(r as SubjectRow).name}
        </span>
      ),
    },
    { key: "code", header: "Code", cell: (r) => (r as SubjectRow).code },
    school,
    session,
    { key: "enrolled", header: "Enrolments", sort: (r) => (r as SubjectRow).enrolled, cell: (r) => (r as SubjectRow).enrolled, className: "tabular-nums" },
  ],
};

const EMPTY: Record<AcademicKind, string> = { sessions: "No academic sessions", programmes: "No programmes", classes: "No classes", subjects: "No subjects" };

function Tab({ kind }: { kind: AcademicKind }) {
  const [query, setQuery] = useState<TableQuery>({ search: "", filters: {}, sort: kind === "sessions" ? { key: "start", dir: "desc" } : { key: "name", dir: "asc" }, page: 0 });
  const list = usePlatformAcademic(kind, query);
  const schools = useApiSchools();
  const state = loadState(true, list);
  if (state.pending || (state.error && !list.data)) return <PageLoading state={state} />;
  const filtered = !!query.search.trim() || Object.values(query.filters).some((v) => v && v !== "__all");
  const schoolFilter: Filter<Row> = { key: "school", label: "Schools", options: (schools.data ?? []).map((s) => ({ value: s.id, label: s.name })), predicate: () => true };
  return (
    <DataTable<Row>
      rows={(list.data?.data ?? []) as Row[]}
      remote={{ total: list.data?.meta.total ?? 0, query, onQuery: setQuery, sortable: Object.keys(ACADEMIC_SORTS[kind]) }}
      pageSize={OVERVIEW_PAGE}
      search={kind === "sessions" ? undefined : (r) => r.school.name}
      searchPlaceholder="Search name, code or school…"
      filters={[schoolFilter, kind === "sessions" ? STATUS : ACTIVE]}
      emptyTitle={filtered ? "Nothing matches these filters." : EMPTY[kind]}
      columns={COLUMNS[kind]}
    />
  );
}
