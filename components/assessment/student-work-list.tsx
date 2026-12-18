"use client";

import { useRouter } from "next/navigation";
import { CircleHelp, NotebookPen, ClipboardCheck } from "lucide-react";
import { DataTable } from "@/components/tables/data-table";
import { StatusBadge, type Tone } from "@/components/common/status-badge";
import { GradePill } from "@/components/assessment/gradebook";
import { ASSESSMENT_TYPES } from "@/components/assessment/assessments-table";
import type { WorkState } from "@/lib/student";
import type { WorkRow } from "@/lib/sources/student-work";
import { fmtAgo, fmtDateTime } from "@/lib/helpers";

const STATE: Record<WorkState, { label: string; tone: Tone }> = {
  todo: { label: "To do", tone: "blue" },
  overdue: { label: "Overdue", tone: "red" },
  submitted: { label: "Submitted", tone: "violet" },
  graded: { label: "Graded", tone: "green" },
  missed: { label: "Missed", tone: "gray" },
};

/** A student's work, with where each piece stands (spec section 35). */
export function StudentWorkList({ rows }: { rows: WorkRow[] }) {
  const router = useRouter();
  const order: WorkState[] = ["overdue", "todo", "submitted", "graded", "missed"];
  return (
    <DataTable
      rows={rows}
      search={(r) => r.a.title}
      onRowClick={(r) => router.push(`/student/assessments/${r.id}`)}
      initialSort={{ key: "state", dir: "asc" }}
      filters={[{ key: "state", label: "Statuses", options: order.map((o) => ({ value: o, label: STATE[o].label })), predicate: (r, v) => r.state === v }]}
      emptyTitle="Nothing assigned yet"
      columns={[
        {
          key: "title",
          header: "Title",
          sort: (r) => r.a.title,
          cell: ({ a, subjectName }) => {
            const Icon = a.type === "quiz" ? CircleHelp : a.type === "assignment" ? NotebookPen : ClipboardCheck;
            return (
              <span className="flex items-center gap-2">
                <Icon className="size-4 shrink-0 text-muted-foreground" />
                <span>
                  <span className="block font-medium">{a.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {subjectName} · {ASSESSMENT_TYPES.find((t) => t.value === a.type)?.label}
                  </span>
                </span>
              </span>
            );
          },
        },
        { key: "due", header: "Due", sort: (r) => r.a.dueDate, cell: ({ a }) => (<span className="whitespace-nowrap"><span className="block">{fmtDateTime(a.dueDate)}</span><span className="text-xs text-muted-foreground">{fmtAgo(a.dueDate)}</span></span>) },
        { key: "marks", header: "Marks", cell: (r) => r.a.totalMarks, className: "tabular-nums" },
        { key: "state", header: "Status", sort: (r) => order.indexOf(r.state), cell: (r) => { const st = STATE[r.state]; return <StatusBadge tone={st.tone}>{st.label}</StatusBadge>; } },
        { key: "score", header: "Score", cell: ({ a, score }) => (score != null ? <span className="flex items-center gap-2 tabular-nums">{score}/{a.totalMarks} <GradePill percent={(score / a.totalMarks) * 100} /></span> : "—") },
      ]}
    />
  );
}
