"use client";

import { useState } from "react";
import { ArrowLeft, BookOpenCheck, CircleDashed, ListChecks, School, Target, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StatCard } from "@/components/dashboard/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { DataTable, type TableQuery } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { PageLoading } from "@/components/api/load-state";
import { OUTCOME_SORTS, OVERVIEW_PAGE, usePlatformOutcomes, usePlatformSchoolOutcomes, usePlatformTeacherOutcomes, type SchoolOutcomeRow } from "@/lib/api/platform-overview";
import { OUTCOME_LABEL, teacherState, type OutcomeStatus } from "@/lib/outcomes";
import { loadState } from "@/lib/sources/load";
import { fmtAgo, fmtDate } from "@/lib/helpers";

const STATUS_TONE = { complete: "green", partial: "amber", missing: "red" } as const;
const statusOf = (outcomes: number, indicators: number): OutcomeStatus => (outcomes && indicators ? "complete" : outcomes || indicators ? "partial" : "missing");
const percentOf = (complete: number, lessons: number) => (lessons ? Math.round((complete / lessons) * 100) : 0);

function Bar({ value }: { value: number }) {
  return (
    <div className="flex min-w-32 items-center gap-2">
      <Progress value={value} className="h-2 flex-1" />
      <span className="w-9 text-right text-xs tabular-nums">{value}%</span>
    </div>
  );
}

const ago = (at: string | null | undefined) =>
  at ? (
    <span className="text-xs whitespace-nowrap text-muted-foreground" title={fmtDate(at)}>
      {fmtAgo(at)}
    </span>
  ) : (
    "—"
  );

/**
 * Learning Outcomes across schools on the server (spec section 25.2): each
 * school's active session, least done first; a school's teachers, then a
 * teacher's lessons, in a side panel. Only whether they are written, never what they say.
 */
export function ServerPlatformOutcomes() {
  const [query, setQuery] = useState<TableQuery>({ search: "", filters: {}, sort: { key: "pct", dir: "asc" }, page: 0 });
  const list = usePlatformOutcomes(query);
  const [school, setSchool] = useState<SchoolOutcomeRow | null>(null);
  const state = loadState(true, list);
  if (state.pending || (state.error && !list.data)) return <PageLoading state={state} />;
  const totals = list.data!.meta.totals;
  const missing = totals.lessons - totals.complete - totals.partial;
  const pct = (n: number) => percentOf(n, totals.lessons);
  if (!totals.schools && !query.search.trim()) return <EmptyState icon={Target} title="No school has an active session" description="Schools appear here once their administrators activate a session." />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Lessons" value={totals.lessons} icon={BookOpenCheck} hint={`${totals.schools} schools · ${totals.teachers} teachers · ${totals.courses} courses`} />
        <StatCard label="Outcomes and indicators" value={`${pct(totals.complete)}%`} icon={ListChecks} tone="green" hint={`${totals.complete} of ${totals.lessons} lessons`} />
        <StatCard label="Outcomes only" value={totals.partial} icon={Target} tone="amber" hint="Indicators still to add" />
        <StatCard label="Not added" value={missing} icon={CircleDashed} tone="rose" hint={`${pct(missing)}% of lessons`} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Schools</CardTitle>
          <CardDescription>Each school&apos;s active session. Select a school to see its teachers.</CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            rows={(list.data?.data ?? []).map((r) => ({ ...r, id: r.school.id }))}
            remote={{ total: list.data?.meta.total ?? 0, query, onQuery: setQuery, sortable: Object.keys(OUTCOME_SORTS) }}
            pageSize={OVERVIEW_PAGE}
            search={(r) => r.school.name}
            searchPlaceholder="Search school…"
            onRowClick={setSchool}
            emptyTitle="Nothing matches these filters."
            columns={[
              {
                key: "name",
                header: "School",
                sort: (r) => r.school.name,
                cell: (r) => (
                  <div>
                    <p className="font-medium">{r.school.name}</p>
                    <p className="text-xs text-muted-foreground">{r.session}</p>
                  </div>
                ),
              },
              { key: "teachers", header: "Teachers", cell: (r) => r.teachers, className: "tabular-nums" },
              { key: "lessons", header: "Lessons", sort: (r) => r.lessons, cell: (r) => r.lessons, className: "tabular-nums" },
              { key: "complete", header: "Done", cell: (r) => r.complete, className: "tabular-nums" },
              { key: "partial", header: "Outcomes only", cell: (r) => r.partial, className: "tabular-nums" },
              { key: "missing", header: "Not added", cell: (r) => r.missing, className: "tabular-nums" },
              { key: "pct", header: "Complete", sort: (r) => r.percent, cell: (r) => <Bar value={r.percent} /> },
              { key: "updated", header: "Last updated", cell: (r) => ago(r.last_updated_at) },
            ]}
          />
        </CardContent>
      </Card>
      <Sheet open={!!school} onOpenChange={(open) => !open && setSchool(null)}>
        <SheetContent side="right" className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-4xl">
          {school && <SchoolPanel key={school.school.id} row={school} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function SchoolPanel({ row }: { row: SchoolOutcomeRow }) {
  const teachers = usePlatformSchoolOutcomes(row.school.id);
  const [teacher, setTeacher] = useState<{ id: string; name: string; complete: number; lessons: number } | null>(null);
  const state = loadState(true, teachers);
  return (
    <>
      <SheetHeader className="border-b pr-12">
        <SheetTitle className="flex items-center gap-2">
          {teacher ? <UserCheck className="size-5" /> : <School className="size-5" />} {teacher ? teacher.name : row.school.name}
        </SheetTitle>
        <SheetDescription>
          {teacher ? `${teacher.complete} of ${teacher.lessons} lessons have outcomes and indicators · ${row.school.name}.` : `${row.complete} of ${row.lessons} lessons have outcomes and indicators · ${row.session}.`}
        </SheetDescription>
      </SheetHeader>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {teacher ? (
          <>
            <Button variant="outline" size="sm" onClick={() => setTeacher(null)}>
              <ArrowLeft /> All teachers
            </Button>
            <Lessons schoolId={row.school.id} teacher={teacher} />
          </>
        ) : state.pending || state.error ? (
          <PageLoading state={state} />
        ) : (
          <DataTable
            rows={(teachers.data?.data ?? []).map((t) => ({ ...t, id: t.teacher.id, percent: percentOf(t.complete, t.lessons) }))}
            search={(t) => t.teacher.name}
            searchPlaceholder="Search teacher…"
            initialSort={{ key: "pct", dir: "asc" }}
            onRowClick={(t) => setTeacher({ id: t.teacher.id, name: t.teacher.name, complete: t.complete, lessons: t.lessons })}
            filters={[{ key: "state", label: "Statuses", options: ["Complete", "In progress", "Not started"].map((v) => ({ value: v, label: v })), predicate: (t, v) => teacherState(t).label === v }]}
            emptyTitle="No courses in this session"
            columns={[
              { key: "name", header: "Teacher", sort: (t) => t.teacher.name, cell: (t) => <span className="font-medium">{t.teacher.name}</span> },
              { key: "lessons", header: "Lessons", sort: (t) => t.lessons, cell: (t) => t.lessons, className: "tabular-nums" },
              { key: "complete", header: "Done", sort: (t) => t.complete, cell: (t) => t.complete, className: "tabular-nums" },
              { key: "partial", header: "Outcomes only", sort: (t) => t.partial, cell: (t) => t.partial, className: "tabular-nums" },
              { key: "missing", header: "Not added", sort: (t) => t.missing, cell: (t) => t.missing, className: "tabular-nums" },
              { key: "pct", header: "Complete", sort: (t) => t.percent, cell: (t) => <Bar value={t.percent} /> },
              {
                key: "state",
                header: "Status",
                sort: (t) => teacherState(t).label,
                cell: (t) => {
                  const s = teacherState(t);
                  return <StatusBadge tone={s.tone}>{s.label}</StatusBadge>;
                },
              },
              { key: "updated", header: "Last updated", sort: (t) => t.last_updated_at ?? "", cell: (t) => ago(t.last_updated_at) },
            ]}
          />
        )}
      </div>
    </>
  );
}

function Lessons({ schoolId, teacher }: { schoolId: string; teacher: { id: string; name: string } }) {
  const lessons = usePlatformTeacherOutcomes(schoolId, teacher.id);
  const state = loadState(true, lessons);
  if (state.pending || state.error) return <PageLoading state={state} />;
  const rows = (lessons.data ?? []).map((l) => ({
    id: l.lesson.id,
    courseTitle: l.course.title,
    sectionTitle: l.section_title,
    title: l.lesson.title,
    status: statusOf(l.outcomes, l.indicators),
    outcomes: l.outcomes,
    indicators: l.indicators,
    updatedAt: l.updated_at,
  }));
  return (
    <DataTable
      rows={rows}
      search={(l) => `${l.title} ${l.courseTitle}`}
      searchPlaceholder="Search lesson…"
      filters={[{ key: "status", label: "Statuses", options: (["missing", "partial", "complete"] as const).map((v) => ({ value: v, label: OUTCOME_LABEL[v] })), predicate: (l, v) => l.status === v }]}
      toolbar={
        <ExportButton
          filename={`learning-outcomes-${teacher.name.replace(/\W+/g, "-")}`}
          header={["Course", "Section", "Lesson", "Status", "Outcomes", "Indicators", "Updated"]}
          rows={() => rows.map((l) => [l.courseTitle, l.sectionTitle, l.title, OUTCOME_LABEL[l.status], l.outcomes, l.indicators, l.updatedAt?.slice(0, 10) ?? ""])}
        />
      }
      columns={[
        {
          key: "course",
          header: "Course",
          sort: (l) => l.courseTitle,
          cell: (l) => (
            <div>
              <p>{l.courseTitle}</p>
              <p className="text-xs text-muted-foreground">{l.sectionTitle}</p>
            </div>
          ),
        },
        { key: "lesson", header: "Lesson", sort: (l) => l.title, cell: (l) => <span className="font-medium">{l.title}</span> },
        { key: "status", header: "Status", sort: (l) => l.status, cell: (l) => <StatusBadge tone={STATUS_TONE[l.status]}>{OUTCOME_LABEL[l.status]}</StatusBadge> },
        {
          key: "counts",
          header: "Written",
          cell: (l) => (
            <span className="text-xs text-muted-foreground tabular-nums">
              {l.outcomes} outcomes · {l.indicators} indicators
            </span>
          ),
        },
        { key: "updated", header: "Updated", sort: (l) => l.updatedAt ?? "", cell: (l) => ago(l.updatedAt) },
      ]}
    />
  );
}
