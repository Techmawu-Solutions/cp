"use client";

import { useState } from "react";
import { DataTable, type Column, type Filter, type TableQuery } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { UrlTabs } from "@/components/common/url-tabs";
import { EmptyState } from "@/components/common/empty-state";
import { ExportButton } from "@/components/tables/export-button";
import { PageLoading } from "@/components/api/load-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UsageChart } from "@/components/dashboard/charts";
import { ASSESSMENT_TYPES } from "@/components/assessment/assessments-table";
import { useApiSchools } from "@/lib/api/schools";
import { ASSESSMENT_SORTS, OVERVIEW_PAGE, RESULT_SORTS, usePlatformAssessments, usePlatformReport, usePlatformResults, type AssessmentRow, type ResultRow } from "@/lib/api/platform-overview";
import { loadState } from "@/lib/sources/load";
import { fmtDateTime } from "@/lib/helpers";

/** Every school's assessments, results and reports on the server (spec sections 35 to 38), read-only. */
export function ServerPlatformAssessments() {
  return (
    <UrlTabs
      tabs={[
        { value: "assessments", label: "Assessments" },
        { value: "results", label: "Results" },
        { value: "reports", label: "Reports" },
      ]}
    >
      {(tab) => (tab === "assessments" ? <AssessmentList /> : tab === "results" ? <Results /> : <Reports />)}
    </UrlTabs>
  );
}

const isFiltered = (q: TableQuery) => !!q.search.trim() || Object.values(q.filters).some((v) => v && v !== "__all");

function useSchoolFilter<T>(): Filter<T> {
  const schools = useApiSchools();
  return { key: "school", label: "Schools", options: (schools.data ?? []).map((s) => ({ value: s.id, label: s.name })), predicate: () => true };
}

const ASSESSMENT_COLUMNS: Column<AssessmentRow>[] = [
  {
    key: "title",
    header: "Assessment",
    sort: (a) => a.title,
    cell: (a) => (
      <div>
        <p className="font-medium">{a.title}</p>
        <p className="text-xs text-muted-foreground">{a.course}</p>
      </div>
    ),
  },
  { key: "type", header: "Type", cell: (a) => ASSESSMENT_TYPES.find((t) => t.value === a.type)?.label },
  { key: "teacher", header: "Teacher", cell: (a) => a.teacher },
  { key: "school", header: "School", sort: (a) => a.school.name, cell: (a) => <span title={a.school.name}>{a.school.short_name}</span> },
  { key: "marks", header: "Marks", cell: (a) => a.total_marks, className: "tabular-nums" },
  { key: "due", header: "Due", sort: (a) => a.due_at, cell: (a) => <span className="whitespace-nowrap">{fmtDateTime(a.due_at)}</span> },
  {
    key: "subs",
    header: "Submitted",
    sort: (a) => a.submitted,
    cell: (a) => (
      <span className="tabular-nums">
        {a.submitted} <span className="text-muted-foreground">({a.graded} graded)</span>
      </span>
    ),
  },
  { key: "status", header: "Status", cell: (a) => <StatusBadge status={a.status} /> },
];

function AssessmentList() {
  const [query, setQuery] = useState<TableQuery>({ search: "", filters: {}, sort: { key: "due", dir: "desc" }, page: 0 });
  const list = usePlatformAssessments(query);
  const schoolFilter = useSchoolFilter<AssessmentRow>();
  const state = loadState(true, list);
  if (state.pending || (state.error && !list.data)) return <PageLoading state={state} />;
  return (
    <DataTable
      rows={list.data?.data ?? []}
      remote={{ total: list.data?.meta.total ?? 0, query, onQuery: setQuery, sortable: Object.keys(ASSESSMENT_SORTS) }}
      pageSize={OVERVIEW_PAGE}
      search={(a) => a.title}
      searchPlaceholder="Search assessment, subject or school…"
      filters={[
        { key: "type", label: "Types", options: ASSESSMENT_TYPES, predicate: () => true },
        { key: "status", label: "Statuses", options: ["draft", "published", "closed"].map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) })), predicate: () => true },
        schoolFilter,
      ]}
      emptyTitle={isFiltered(query) ? "Nothing matches these filters." : "No assessments"}
      columns={ASSESSMENT_COLUMNS}
    />
  );
}

const pct = (n: number, digits = 1) => `${n.toFixed(digits)}%`;

function Results() {
  const [query, setQuery] = useState<TableQuery>({ search: "", filters: {}, sort: { key: "avg", dir: "desc" }, page: 0 });
  const list = usePlatformResults(query);
  const schoolFilter = useSchoolFilter<ResultRow>();
  const state = loadState(true, list);
  if (state.pending || (state.error && !list.data)) return <PageLoading state={state} />;
  const rows = list.data?.data ?? [];
  return (
    <DataTable
      rows={rows}
      remote={{ total: list.data?.meta.total ?? 0, query, onQuery: setQuery, sortable: Object.keys(RESULT_SORTS) }}
      pageSize={OVERVIEW_PAGE}
      search={(r) => r.title}
      searchPlaceholder="Search assessment, subject or school…"
      filters={[schoolFilter]}
      toolbar={
        <ExportButton
          filename="assessment-results"
          header={["Assessment", "School", "Graded", "Average %", "Highest %", "Lowest %", "Pass rate %"]}
          rows={() => rows.map((r) => [r.title, r.school.short_name, r.graded, r.average.toFixed(1), r.highest.toFixed(0), r.lowest.toFixed(0), r.pass_rate.toFixed(0)])}
        />
      }
      emptyTitle={isFiltered(query) ? "Nothing matches these filters." : "No graded work yet"}
      columns={[
        {
          key: "t",
          header: "Assessment",
          sort: (r) => r.title,
          cell: (r) => (
            <div>
              <p className="font-medium">{r.title}</p>
              <p className="text-xs text-muted-foreground">{r.course}</p>
            </div>
          ),
        },
        { key: "s", header: "School", cell: (r) => <span title={r.school.name}>{r.school.short_name}</span> },
        { key: "g", header: "Graded", sort: (r) => r.graded, cell: (r) => r.graded, className: "tabular-nums" },
        { key: "avg", header: "Average", sort: (r) => r.average, cell: (r) => pct(r.average), className: "tabular-nums" },
        { key: "hi", header: "Highest", cell: (r) => pct(r.highest, 0), className: "tabular-nums" },
        { key: "lo", header: "Lowest", cell: (r) => pct(r.lowest, 0), className: "tabular-nums" },
        { key: "pass", header: "Pass rate", sort: (r) => r.pass_rate, cell: (r) => pct(r.pass_rate, 0), className: "tabular-nums" },
      ]}
    />
  );
}

function Reports() {
  const report = usePlatformReport(true);
  const state = loadState(true, report);
  if (state.pending || state.error || !report.data) return <PageLoading state={state} />;
  const { by_subject: subjects, by_school: schools, schools_total: total } = report.data;
  if (!schools.length) return <EmptyState title="No graded work yet" description="Averages appear here once teachers grade students' work." />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Average score by subject</CardTitle>
        </CardHeader>
        <CardContent>
          <UsageChart data={subjects.map((s) => ({ label: s.name, average: s.average }))} series={[{ key: "average", label: "Average %" }]} layout="vertical" height={Math.max(220, subjects.length * 34)} percent />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Average score by school</CardTitle>
          {total > schools.length && (
            <CardDescription>
              {`The best ${schools.length} of ${total} schools.`}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {schools.map((s) => (
            <div key={s.id} className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">{s.assessments} graded assessments</p>
              </div>
              <p className="text-xl font-semibold tabular-nums">{s.average.toFixed(1)}%</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
