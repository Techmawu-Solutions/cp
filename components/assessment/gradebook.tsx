"use client";

import { StudentName } from "@/components/common/student-name";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/common/empty-state";
import { ExportButton } from "@/components/tables/export-button";
import { useCurrentUser } from "@/lib/session";
import { UsageChart } from "@/components/dashboard/charts";
import { classWindow, gradebook, studentPerformance, type ClassWindow, type SchoolData } from "@/lib/queries";
import { gradeLabels } from "@/lib/grading";
import { useGrading } from "@/lib/sources/grading";
import { studentName } from "@/lib/session";
import { useStore } from "@/lib/store";
import { setScore } from "@/lib/actions";
import { avg, fmtDate } from "@/lib/helpers";
import type { Assessment, Course, Submission } from "@/lib/types";
import { cn } from "@/lib/utils";

const TYPE_LABEL: Record<string, string> = { assignment: "Assignment", quiz: "Quiz", test: "Test", project: "Project", examination: "Exam" };
const TYPE_PLURAL: Record<string, string> = { assignment: "Assignments", quiz: "Quizzes", test: "Tests", project: "Projects", examination: "Exams" };

/** One student's line in a gradebook, worked out from the demo store or the server. */
export interface GradebookRow {
  id: string;
  /** The name as the table shows it, with the username under it. */
  cell: React.ReactNode;
  name: string;
  studentNumber: string;
  transferred: boolean;
  window?: ClassWindow;
  /** The class they moved to part-way through, by name. */
  movedTo?: string;
  cells: ({ score: number | null; status: Submission["status"] } | null)[];
  counts: boolean[];
  earned: number;
  possible: number;
  percent: number | null;
}

/** Gradebook (spec section 38) with class performance (spec section 39), from the demo store. */
export function Gradebook({ course, data, editable }: { course: Course; data: Pick<SchoolData, "assessments" | "submissions" | "placements" | "byId"> & Partial<Pick<SchoolData, "enrollments" | "pastEnrollments" | "classMoves">>; editable: boolean }) {
  const gb = useMemo(() => gradebook(course, data), [course, data]);
  const rows: GradebookRow[] = gb.rows.map((r) => ({
    id: r.student.id,
    cell: <StudentName student={r.student} />,
    name: studentName(r.student),
    studentNumber: r.student.studentNumber,
    transferred: r.student.status === "transferred",
    window: r.window,
    movedTo: r.movedTo ? data.byId.class.get(r.movedTo)?.name : undefined,
    cells: r.cells,
    counts: r.counts,
    earned: r.earned,
    possible: r.possible,
    percent: r.percent,
  }));
  return (
    <GradebookTable
      title={course.title}
      assessments={gb.assessments}
      rows={rows}
      editable={editable}
      onScore={(a, studentId, v) => setScore(a, studentId, v)}
      performance={(studentId) => <PerformanceBreakdown studentId={studentId} course={course} data={data} />}
      onExported={(f) => useStore.getState().audit({ schoolId: course.schoolId, action: "Grade exported", target: `${course.title} gradebook (${f === "excel" ? "Excel" : "CSV"})`, category: "assessment" })}
    />
  );
}

/** The gradebook's figures, table, grade bands and each student's performance, whichever store the rows came from. */
export function GradebookTable({ title, assessments, rows, editable, onScore, performance, onExported }: { title: string; assessments: Assessment[]; rows: GradebookRow[]; editable: boolean; onScore: (a: Assessment, studentId: string, v: number | null) => void; performance: (studentId: string) => React.ReactNode; onExported?: (format: "excel" | "csv") => void }) {
  const me = useCurrentUser();
  const [perfFor, setPerfFor] = useState<GradebookRow | null>(null);
  const percents = rows.map((r) => r.percent).filter((p): p is number => p != null);
  const { scheme, grade } = useGrading();
  const stats = { average: avg(percents), highest: percents.length ? Math.max(...percents) : 0, lowest: percents.length ? Math.min(...percents) : 0, pass: percents.length ? (percents.filter((p) => grade(p).passing).length / percents.length) * 100 : 0 };
  const distribution = gradeLabels(scheme).map((g) => ({ label: g, students: percents.filter((p) => grade(p).letter === g).length }));

  if (rows.length === 0) return <EmptyState title="No students in this class" />;
  if (assessments.length === 0) return <EmptyState title="No assessments yet" description="Grades appear here once you create and grade assessments." />;

  const exportRows = () => rows.map((r) => [r.studentNumber, r.name, ...r.cells.map((c, i) => (r.counts[i] ? (c?.score ?? "") : "n/a")), r.earned, r.possible, r.percent != null ? Number(r.percent.toFixed(1)) : "", r.percent != null ? grade(r.percent).letter : ""]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Average score", value: `${stats.average.toFixed(1)}%` },
          { label: "Highest score", value: `${stats.highest.toFixed(0)}%` },
          { label: "Lowest score", value: `${stats.lowest.toFixed(0)}%` },
          { label: "Pass rate", value: `${stats.pass.toFixed(0)}%` },
        ].map((s) => (
          <Card key={s.label} size="sm" className="px-4">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="text-2xl font-semibold tabular-nums">{s.value}</p>
          </Card>
        ))}
      </div>

      <Card className="gap-0 p-0">
        <div className="flex flex-wrap items-center gap-2 border-b p-3 print:hidden">
          <p className="flex-1 text-sm text-muted-foreground">{editable ? "Click a score to edit it. Totals and grades update instantly." : "Scores are read-only."}</p>
          {me?.can("assessments.export") && <ExportButton
            print
            filename={`gradebook-${title.replace(/\W+/g, "-")}`}
            header={["Student ID", "Student", ...assessments.map((a) => `${a.title} (/${a.totalMarks})`), "Total", "Out of", "%", "Grade"]}
            rows={exportRows}
            onExported={onExported}
          />}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="sticky left-0 z-10 min-w-44 bg-muted/40 px-3 py-2 text-left font-medium uppercase">Student</th>
                {assessments.map((a) => (
                  <th key={a.id} className="min-w-24 px-2 py-2 text-right font-medium" title={a.title}>
                    <span className="block text-[10px] tracking-wide uppercase">{TYPE_LABEL[a.type]}</span>
                    <span className="block max-w-28 truncate normal-case">{a.title.replace(/^(Assignment|Quiz) \d+ — /, "")}</span>
                    <span className="font-normal">/{a.totalMarks}</span>
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-medium uppercase">Total</th>
                <th className="px-3 py-2 text-right font-medium uppercase">%</th>
                <th className="px-3 py-2 text-center font-medium uppercase">Grade</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t hover:bg-muted/30">
                  <td className="sticky left-0 bg-card px-3 py-1.5">
                    <button className="text-left hover:underline" onClick={() => setPerfFor(r)}>
                      {r.cell}
                    </button>
                    {/* Joined or left part-way through the session (spec section 22.5). */}
                    {r.window?.until ? (
                      <p className="text-[11px] text-muted-foreground">{r.transferred && !r.movedTo ? `Transferred to another school on ${fmtDate(r.window.until)}` : `Moved to ${r.movedTo ?? "another class"} on ${fmtDate(r.window.until)}`}</p>
                    ) : r.window?.from ? (
                      <p className="text-[11px] text-muted-foreground">In this class from {fmtDate(r.window.from)}</p>
                    ) : null}
                  </td>
                  {assessments.map((a, i) => (
                    <td key={a.id} className="px-2 py-1 text-right">
                      {r.counts[i] ? (
                        <ScoreCell value={r.cells[i]?.score ?? null} max={a.totalMarks} editable={editable && !r.window?.until} pending={r.cells[i]?.status === "submitted" || r.cells[i]?.status === "late"} onChange={(v) => onScore(a, r.id, v)} />
                      ) : (
                        <span className="block px-1.5 py-1 text-xs text-muted-foreground" title={r.window?.until ? (r.transferred && !r.movedTo ? "Due after the student transferred to another school, so it doesn't count" : "Due after the student moved to another class, so it doesn't count here") : "Due before the student joined this class, so it doesn't count for them"}>
                          n/a
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {r.earned}
                    <span className="text-muted-foreground">/{r.possible}</span>
                  </td>
                  <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{r.percent != null ? r.percent.toFixed(0) : "—"}</td>
                  <td className="px-3 py-1.5 text-center">{r.percent != null && <GradePill percent={r.percent} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Grade distribution</CardTitle>
          <CardDescription>WAEC grading bands</CardDescription>
        </CardHeader>
        <CardContent>
          <UsageChart data={distribution} series={[{ key: "students", label: "Students" }]} height={200} />
        </CardContent>
      </Card>

      <Dialog open={!!perfFor} onOpenChange={(o) => !o && setPerfFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Student Performance</DialogTitle>
            <DialogDescription>
              {perfFor?.name} · {title}
            </DialogDescription>
          </DialogHeader>
          {perfFor && performance(perfFor.id)}
        </DialogContent>
      </Dialog>
    </div>
  );
}


export function PerformanceBreakdown({ studentId, course, data }: { studentId: string; course: Course; data: Pick<SchoolData, "assessments" | "submissions"> & Partial<Pick<SchoolData, "enrollments" | "pastEnrollments">> }) {
  const window = data.enrollments ? classWindow(course, studentId, { enrollments: data.enrollments, pastEnrollments: data.pastEnrollments }) : undefined;
  return <PerformanceBars perf={studentPerformance(studentId, data.assessments.filter((a) => a.courseId === course.id), data.submissions, window)} />;
}

/** A subject's average mark on the student's dashboard: the same figure as on the Grades page, and nothing until work is marked. */
export function AverageMark({ percent, schoolId }: { percent: number | null | undefined; schoolId?: string }) {
  if (percent == null) return null;
  return (
    <p className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
      Average mark
      <span className="flex items-center gap-1.5 tabular-nums">
        {percent.toFixed(0)}% <GradePill percent={percent} schoolId={schoolId} />
      </span>
    </p>
  );
}

/** Percentages by kind of work, and overall (spec section 39). */
export function PerformanceBars({ perf }: { perf: { byType: Record<string, number>; overall: number | null } }) {
  const rows = Object.entries(perf.byType);
  if (!rows.length) return <p className="text-sm text-muted-foreground">No graded work yet.</p>;
  return (
    <div className="space-y-3">
      {rows.map(([type, pct]) => (
        <div key={type}>
          <div className="mb-1 flex justify-between text-sm">
            <span>{TYPE_PLURAL[type] ?? type}</span>
            <span className="font-medium tabular-nums">{pct.toFixed(0)}%</span>
          </div>
          <Progress value={pct} />
        </div>
      ))}
      {perf.overall != null && (
        <div className="flex items-center justify-between border-t pt-3">
          <span className="font-medium">Overall</span>
          <span className="flex items-center gap-2 text-lg font-semibold tabular-nums">
            {perf.overall.toFixed(0)}% <GradePill percent={perf.overall} />
          </span>
        </div>
      )}
    </div>
  );
}

const PILL_TONE = {
  high: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  pass: "bg-blue-500/12 text-blue-700 dark:text-blue-300",
  low: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  fail: "bg-red-500/12 text-red-700 dark:text-red-300",
};

/** The percentage as a grade in the school's scheme; `schoolId` for a school other than the one on screen (a parent's child's). */
export function GradePill({ percent, schoolId }: { percent: number; schoolId?: string }) {
  const g = useGrading(schoolId).grade(percent);
  const tone = PILL_TONE[!g.passing ? "fail" : percent >= 70 ? "high" : percent >= 50 ? "pass" : "low"];
  return <span className={cn("inline-block rounded px-1.5 py-0.5 font-sans text-xs font-semibold", tone)} title={g.remark}>{g.letter}</span>;
}

function ScoreCell({ value, max, editable, pending, onChange }: { value: number | null; max: number; editable: boolean; pending?: boolean; onChange: (v: number | null) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  if (!editable || !editing)
    return (
      <button
        type="button"
        disabled={!editable}
        onClick={() => (setDraft(value == null ? "" : String(value)), setEditing(true))}
        className={cn("w-full rounded px-1.5 py-1 text-right tabular-nums", editable && "hover:bg-accent", value == null && "text-muted-foreground")}
        title={pending ? "Submitted — awaiting grading" : undefined}
      >
        {value ?? (pending ? <span className="text-xs text-amber-600">to grade</span> : "—")}
      </button>
    );
  const commit = () => {
    setEditing(false);
    if (draft.trim() === "") return value !== null && onChange(null);
    const n = Number(draft);
    if (Number.isNaN(n) || n < 0 || n > max) return toast.error(`Score must be between 0 and ${max}`);
    if (n !== value) onChange(n);
  };
  return (
    <input
      autoFocus
      inputMode="decimal"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setEditing(false);
      }}
      className="w-16 rounded border border-primary bg-background px-1.5 py-0.5 text-right tabular-nums outline-none"
      aria-label="Score"
    />
  );
}
