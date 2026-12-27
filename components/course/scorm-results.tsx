"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { StatusBadge } from "@/components/common/status-badge";
import { StudentName } from "@/components/common/student-name";
import { PageLoading } from "@/components/api/load-state";
import { useScormResults } from "@/lib/sources/scorm";
import { fmtDateTime } from "@/lib/helpers";
import type { ContentItem } from "@/lib/types";

const TONE: Record<string, "green" | "red" | "amber" | "gray" | "blue"> = { Passed: "green", Completed: "green", Failed: "red", "In progress": "amber", "Not started": "gray" };
const mins = (s: number) => (s ? `${Math.max(1, Math.round(s / 60))} min` : "—");

/** Per-learner SCORM results for teachers (spec section 26.2): status, score, time, last activity. */
export function ScormResults({ item }: { item: ContentItem }) {
  const { state, rows } = useScormResults(item);
  const done = rows.filter((r) => r.status === "Completed" || r.status === "Passed").length;
  if (state.pending || state.error) return <PageLoading state={state} />;

  return (
    <Card className="mx-auto mt-6 max-w-4xl">
      <CardHeader>
        <CardTitle>Learner results</CardTitle>
        <CardDescription>
          {done} of {rows.length} students completed · recorded from the package through the SCORM run-time ({item.scorm?.versionLabel})
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DataTable
          rows={rows}
          search={(r) => `${r.name} ${r.username}`}
          searchPlaceholder="Search student…"
          initialSort={{ key: "student", dir: "asc" }}
          toolbar={
            <ExportButton
              filename={`scorm-results-${item.title.replace(/\W+/g, "-")}`}
              header={["Student", "Username", "Status", "Score %", "Time (min)", "Last activity", "Completed"]}
              rows={() => rows.map((r) => [r.name, r.username, r.status, r.scorePercent ?? "", Math.round(r.totalSeconds / 60), r.lastActivity ?? "", r.completedAt ?? ""])}
            />
          }
          columns={[
            {
              key: "student",
              header: "Student",
              sort: (r) => r.sortName,
              cell: (r) =>
                r.student ? (
                  <StudentName student={r.student} />
                ) : (
                  <span className="inline-block min-w-0 leading-tight">
                    <span className="block truncate font-medium">{r.name}</span>
                    <span className="block truncate tabular-nums text-[11px] leading-tight text-muted-foreground">{r.username}</span>
                  </span>
                ),
            },
            { key: "status", header: "Status", sort: (r) => r.status, cell: (r) => <StatusBadge tone={TONE[r.status] ?? "gray"}>{r.status}</StatusBadge> },
            { key: "score", header: "Score", sort: (r) => r.scorePercent ?? -1, cell: (r) => (r.scorePercent != null ? `${r.scorePercent}%` : "—"), className: "tabular-nums" },
            { key: "time", header: "Time", sort: (r) => r.totalSeconds, cell: (r) => mins(r.totalSeconds), className: "tabular-nums" },
            { key: "last", header: "Last activity", sort: (r) => r.lastActivity ?? "", cell: (r) => (r.lastActivity ? <span className="text-xs whitespace-nowrap">{fmtDateTime(r.lastActivity)}</span> : "—") },
          ]}
        />
      </CardContent>
    </Card>
  );
}
