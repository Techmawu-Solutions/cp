"use client";

import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/tables/data-table";
import { SessionBanner } from "@/components/academic/session-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/api/load-state";
import { useCoursesSource, type CourseRow } from "@/lib/sources/courses";
import { useScope } from "@/lib/session";
import { useLiveNow } from "@/lib/live";
import { LiveBadge } from "@/components/classroom/live-badge";

export default function SchoolCoursesPage() {
  return (
    <RequirePermission perm="courses.view">
      <Courses />
    </RequirePermission>
  );
}

/** The distinct values of one column, for a filter. */
const choices = (rows: CourseRow[], value: (c: CourseRow) => string, label: (c: CourseRow) => string) =>
  [...new Map(rows.map((c) => [value(c), label(c)])).entries()].map(([v, l]) => ({ value: v, label: l })).sort((a, b) => a.label.localeCompare(b.label));

function Courses() {
  const { session } = useScope();
  const { state, rows } = useCoursesSource(false);
  const router = useRouter();
  const { byCourse } = useLiveNow();
  if (state.pending || state.error) return <PageLoading state={state} />;
  // Assessments aren't on the server yet, so the column waits for them.
  const withAssessments = rows.some((c) => c.assessments !== null);
  return (
    <>
      <PageHeader title="Courses" description={`Every subject taught to every class in ${session.label}. A course is created automatically when a teacher is assigned.`} breadcrumbs={[{ label: "Courses" }]} />
      <SessionBanner />
      <DataTable
        rows={rows}
        search={(c) => c.title}
        onRowClick={(c) => router.push(`/school/courses/${c.id}`)}
        initialSort={{ key: "title", dir: "asc" }}
        emptyTitle="No courses in this session"
        filters={[
          { key: "class", label: "Classes", options: choices(rows, (c) => c.classId, (c) => c.className), predicate: (c, v) => c.classId === v },
          { key: "subject", label: "Subjects", options: choices(rows, (c) => c.subjectId, (c) => c.subjectName), predicate: (c, v) => c.subjectId === v },
          { key: "teacher", label: "Teachers", options: choices(rows, (c) => c.teacherId, (c) => c.teacherName), predicate: (c, v) => c.teacherId === v },
        ]}
        columns={[
          { key: "title", header: "Course", sort: (c) => c.title, cell: (c) => (<span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: c.subjectColor }} /><span className="font-medium">{c.title}</span>{byCourse.has(c.id) && <LiveBadge />}</span>) },
          { key: "teacher", header: "Teacher", sort: (c) => c.teacherName, cell: (c) => c.teacherName },
          { key: "students", header: "Students", sort: (c) => c.students, cell: (c) => c.students, className: "tabular-nums" },
          { key: "modules", header: "Modules", sort: (c) => c.sections, cell: (c) => c.sections, className: "tabular-nums" },
          { key: "items", header: "Content", sort: (c) => c.items, cell: (c) => c.items, className: "tabular-nums" },
          ...(withAssessments ? [{ key: "asm", header: "Assessments", sort: (c: CourseRow) => c.assessments ?? 0, cell: (c: CourseRow) => c.assessments, className: "tabular-nums" }] : []),
        ]}
      />
    </>
  );
}
