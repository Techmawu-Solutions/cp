"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpenCheck, CircleDashed, ListChecks, Target, UserCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StatCard } from "@/components/dashboard/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { DataTable } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { PageLoading } from "@/components/api/load-state";
import { useStore } from "@/lib/store";
import { OUTCOME_LABEL, teacherState } from "@/lib/outcomes";
import { useOutcomesSource, type LessonLine } from "@/lib/sources/outcomes";
import { fmtAgo, fmtDate } from "@/lib/helpers";
import type { Course } from "@/lib/types";

const STATUS_TONE = { complete: "green", partial: "amber", missing: "red" } as const;

/**
 * Which teachers have written learning outcomes and indicators for their
 * lessons (spec section 25.2). Used by school administrators (their school, the
 * session being viewed) and the Super Administrator (every school's active
 * session). Lesson content itself isn't shown — only whether it's been written.
 */
export function OutcomesReport({ courses, showSchool, lessonHref }: { courses: Course[]; showSchool?: boolean; lessonHref?: (row: LessonLine) => string }) {
  const schools = useStore((s) => s.schools);
  const [picked, setPicked] = useState<string | null>(null);
  const src = useOutcomesSource(courses, picked);
  const { teachers: rows, lessons: chosenLessons } = src;
  const school = (id: string) => schools.find((x) => x.id === id)?.shortName ?? "";
  const total = rows.reduce((n, r) => n + r.lessons, 0);
  const complete = rows.reduce((n, r) => n + r.complete, 0);
  const partial = rows.reduce((n, r) => n + r.partial, 0);
  const missing = total - complete - partial;
  const doneTeachers = rows.filter((r) => r.lessons > 0 && r.complete === r.lessons).length;
  const withLessons = rows.filter((r) => r.lessons > 0).length;
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const chosen = rows.find((r) => r.teacherId === picked);

  if (src.state.pending || src.state.error) return <PageLoading state={src.state} />;
  if (!src.courses) return <EmptyState icon={Target} title="No courses in this session" description="Courses and their lessons appear here once teachers are assigned." />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Lessons" value={total} icon={BookOpenCheck} hint={`${rows.length} teachers · ${src.courses} courses`} />
        <StatCard label="Outcomes and indicators" value={`${pct(complete)}%`} icon={ListChecks} tone="green" hint={`${complete} of ${total} lessons`} />
        <StatCard label="Outcomes only" value={partial} icon={Target} tone="amber" hint="Indicators still to add" />
        <StatCard label="Not added" value={missing} icon={CircleDashed} tone="rose" hint={`${withLessons - doneTeachers} teachers still to finish · ${doneTeachers} complete`} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Teachers</CardTitle>
          <CardDescription>Select a teacher to see each lesson. Outcomes and indicators are for staff only; students never see them.</CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            rows={rows.map((r) => ({ ...r, id: r.teacherId }))}
            search={(r) => `${r.name} ${school(r.schoolId)}`}
            searchPlaceholder="Search teacher…"
            initialSort={{ key: "pct", dir: "asc" }}
            onRowClick={(r) => setPicked(r.teacherId)}
            filters={[
              { key: "state", label: "Statuses", options: ["Complete", "In progress", "Not started"].map((v) => ({ value: v, label: v })), predicate: (r, v) => teacherState(r).label === v },
              ...(showSchool ? [{ key: "school", label: "Schools", options: [...new Set(rows.map((r) => r.schoolId))].map((id) => ({ value: id, label: schools.find((s) => s.id === id)?.name ?? id })), predicate: (r: { schoolId: string }, v: string) => r.schoolId === v }] : []),
            ]}
            toolbar={
              <ExportButton
                filename="learning-outcomes-by-teacher"
                header={["Teacher", ...(showSchool ? ["School"] : []), "Courses", "Lessons", "Outcomes and indicators", "Outcomes only", "Not added", "Complete %", "Status", "Last updated"]}
                rows={() => rows.map((r) => [r.name, ...(showSchool ? [school(r.schoolId)] : []), r.courses, r.lessons, r.complete, r.partial, r.missing, r.percent, teacherState(r).label, r.lastUpdated ? r.lastUpdated.slice(0, 10) : ""])}
              />
            }
            columns={[
              { key: "name", header: "Teacher", sort: (r) => r.name, cell: (r) => (<div><p className="font-medium">{r.name}</p>{showSchool && <p className="text-xs text-muted-foreground">{school(r.schoolId)}</p>}</div>) },
              { key: "lessons", header: "Lessons", sort: (r) => r.lessons, cell: (r) => r.lessons, className: "tabular-nums" },
              { key: "complete", header: "Done", sort: (r) => r.complete, cell: (r) => r.complete, className: "tabular-nums" },
              { key: "partial", header: "Outcomes only", sort: (r) => r.partial, cell: (r) => r.partial, className: "tabular-nums" },
              { key: "missing", header: "Not added", sort: (r) => r.missing, cell: (r) => r.missing, className: "tabular-nums" },
              { key: "pct", header: "Complete", sort: (r) => r.percent, cell: (r) => (<div className="flex min-w-32 items-center gap-2"><Progress value={r.percent} className="h-2 flex-1" /><span className="w-9 text-right text-xs tabular-nums">{r.percent}%</span></div>) },
              { key: "state", header: "Status", sort: (r) => teacherState(r).label, cell: (r) => { const s = teacherState(r); return <StatusBadge tone={s.tone}>{s.label}</StatusBadge>; } },
              { key: "updated", header: "Last updated", sort: (r) => r.lastUpdated ?? "", cell: (r) => (r.lastUpdated ? <span className="text-xs whitespace-nowrap text-muted-foreground" title={fmtDate(r.lastUpdated)}>{fmtAgo(r.lastUpdated)}</span> : "—") },
            ]}
          />
        </CardContent>
      </Card>

      {/* A side panel, so the lessons show at once wherever the teacher's row is in the list. */}
      <Sheet open={!!chosen} onOpenChange={(open) => !open && setPicked(null)}>
        <SheetContent side="right" className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-4xl">
          {chosen && (
            <>
              <SheetHeader className="border-b pr-12">
                <SheetTitle className="flex items-center gap-2">
                  <UserCheck className="size-5" /> {chosen.name}
                </SheetTitle>
                <SheetDescription>
                  {chosen.complete} of {chosen.lessons} lessons have outcomes and indicators{showSchool ? ` · ${school(chosen.schoolId)}` : ""}.
                </SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {src.lessonsState.pending || src.lessonsState.error ? (
                  <PageLoading state={src.lessonsState} />
                ) : (
                <DataTable
                  rows={chosenLessons}
                  search={(l) => `${l.title} ${l.courseTitle}`}
                  searchPlaceholder="Search lesson…"
                  filters={[{ key: "status", label: "Statuses", options: (["missing", "partial", "complete"] as const).map((v) => ({ value: v, label: OUTCOME_LABEL[v] })), predicate: (l, v) => l.status === v }]}
                  toolbar={<ExportButton filename={`learning-outcomes-${chosen.name.replace(/\W+/g, "-")}`} header={["Course", "Section", "Lesson", "Status", "Outcomes", "Indicators", "Updated"]} rows={() => chosenLessons.map((l) => [l.courseTitle, l.sectionTitle, l.title, OUTCOME_LABEL[l.status], l.outcomes, l.indicators, l.updatedAt?.slice(0, 10) ?? ""])} />}
                  columns={[
                    { key: "course", header: "Course", sort: (l) => l.courseTitle, cell: (l) => (<div><p>{l.courseTitle}</p><p className="text-xs text-muted-foreground">{l.sectionTitle}</p></div>) },
                    { key: "lesson", header: "Lesson", sort: (l) => l.title, cell: (l) => (lessonHref ? <Link href={lessonHref(l)} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{l.title}</Link> : <span className="font-medium">{l.title}</span>) },
                    { key: "status", header: "Status", sort: (l) => l.status, cell: (l) => <StatusBadge tone={STATUS_TONE[l.status]}>{OUTCOME_LABEL[l.status]}</StatusBadge> },
                    { key: "counts", header: "Written", cell: (l) => <span className="text-xs text-muted-foreground tabular-nums">{l.outcomes} outcomes · {l.indicators} indicators</span> },
                    { key: "updated", header: "Updated", sort: (l) => l.updatedAt ?? "", cell: (l) => (l.updatedAt ? <span className="text-xs whitespace-nowrap text-muted-foreground">{fmtAgo(l.updatedAt)}</span> : "—") },
                  ]}
                />
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
