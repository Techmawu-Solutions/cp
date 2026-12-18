"use client";

import { DataTable } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { useStore } from "@/lib/store";
import { fmtDateTime } from "@/lib/helpers";
import type { Assessment } from "@/lib/types";

export interface RowInfo {
  courseTitle: string;
  teacher: string;
  submitted: number;
  graded: number;
}

export const ASSESSMENT_TYPES: { value: Assessment["type"]; label: string }[] = [
  { value: "quiz", label: "Quiz" },
  { value: "assignment", label: "Assignment" },
  { value: "test", label: "Test" },
  { value: "project", label: "Project" },
  { value: "examination", label: "Examination" },
];

/**
 * A list of assessments. `info` says what each row shows beside the
 * assessment (its course, teacher and work handed in); pages give it from
 * their source, and without it the demo store answers.
 */
export function AssessmentsTable({ rows, showSchool, onRowClick, info }: { rows: Assessment[]; showSchool?: boolean; onRowClick?: (a: Assessment) => void; info?: (a: Assessment) => RowInfo }) {
  const db = useStore();
  const fromStore = (a: Assessment): RowInfo => {
    const subs = db.submissions.filter((s) => s.assessmentId === a.id);
    const t = db.teachers.find((x) => x.id === a.teacherId);
    return {
      courseTitle: `${db.subjects.find((s) => s.id === a.subjectId)?.name ?? ""} — ${db.classes.find((c) => c.id === a.classId)?.name ?? ""}`,
      teacher: t ? `${t.title} ${t.lastName}` : "",
      submitted: subs.length,
      graded: subs.filter((x) => x.status === "graded").length,
    };
  };
  const of = info ?? fromStore;
  return (
    <DataTable
      rows={rows}
      onRowClick={onRowClick}
      search={(a) => `${a.title} ${of(a).courseTitle}`}
      initialSort={{ key: "due", dir: "desc" }}
      filters={[
        { key: "type", label: "Types", options: ASSESSMENT_TYPES, predicate: (a, v) => a.type === v },
        { key: "status", label: "Statuses", options: ["draft", "published", "closed"].map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) })), predicate: (a, v) => a.status === v },
      ]}
      emptyTitle="No assessments"
      columns={[
        { key: "title", header: "Assessment", sort: (a) => a.title, cell: (a) => (<div><p className="font-medium">{a.title}</p><p className="text-xs text-muted-foreground">{of(a).courseTitle}</p></div>) },
        { key: "type", header: "Type", sort: (a) => a.type, cell: (a) => ASSESSMENT_TYPES.find((t) => t.value === a.type)?.label },
        { key: "teacher", header: "Teacher", cell: (a) => of(a).teacher },
        ...(showSchool ? [{ key: "school", header: "School", cell: (a: Assessment) => db.schools.find((s) => s.id === a.schoolId)?.shortName }] : []),
        { key: "marks", header: "Marks", cell: (a) => a.totalMarks, className: "tabular-nums" },
        { key: "due", header: "Due", sort: (a) => a.dueDate, cell: (a) => <span className="whitespace-nowrap">{fmtDateTime(a.dueDate)}</span> },
        { key: "subs", header: "Submitted", sort: (a) => of(a).submitted, cell: (a) => { const i = of(a); return <span className="tabular-nums">{i.submitted} <span className="text-muted-foreground">({i.graded} graded)</span></span>; } },
        { key: "status", header: "Status", sort: (a) => a.status, cell: (a) => <StatusBadge status={a.status} /> },
      ]}
    />
  );
}
