"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AlarmClock, CalendarCheck2, CalendarClock, CalendarX2, Timer, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { StatCard } from "@/components/dashboard/stat-card";
import { UsageChart } from "@/components/dashboard/charts";
import { DataTable } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { PageLoading } from "@/components/api/load-state";
import { livePageFor, useLiveClass } from "@/lib/api/live";
import { useClassReport, useStudentAttendance, useTeacherDelivery, type ClassReport, type ReportPeriod } from "@/lib/api/recordings";
import { loadState } from "@/lib/sources/load";
import { useCurrentUser, useScope } from "@/lib/session";
import { useNow } from "@/lib/use-now";
import { fmtDate, fmtDateLong, fmtDateTime, fmtTime } from "@/lib/helpers";
import { fmtMinutes } from "@/lib/live-reports";
import { cn } from "@/lib/utils";

/**
 * Live class accountability on the server (spec section 40.1, cpback Phase
 * 6c): teachers' delivery and students' attendance for a week, month, term
 * or year, a student's own summary, and one class's report with a timeline.
 */

const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v)}%`);

function RateBar({ value }: { value: number | null }) {
  if (value == null) return <span className="text-muted-foreground">—</span>;
  const tone = value >= 80 ? "bg-emerald-500" : value >= 60 ? "bg-amber-500" : "bg-red-500";
  return (
    <span className="flex min-w-24 items-center gap-2">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <span className={cn("block h-full rounded-full", tone)} style={{ width: `${Math.min(100, value)}%` }} />
      </span>
      <span className="w-9 text-right text-xs tabular-nums">{Math.round(value)}%</span>
    </span>
  );
}

function PeriodTabs({ value, onChange, termLabel }: { value: ReportPeriod; onChange: (p: ReportPeriod) => void; termLabel: string }) {
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as ReportPeriod)}>
      <TabsList>
        <TabsTrigger value="week">This week</TabsTrigger>
        <TabsTrigger value="month">This month</TabsTrigger>
        <TabsTrigger value="term">{termLabel}</TabsTrigger>
        <TabsTrigger value="year">Academic year</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

function useTermLabel() {
  const { session } = useScope();
  return session.current?.type === "term" ? "This term" : "This semester";
}

/** Teachers' delivery (school staff, or a teacher's own) and students' attendance. */
export function ApiLiveReports({ teachers = true }: { teachers?: boolean }) {
  const termLabel = useTermLabel();
  const [period, setPeriod] = useState<ReportPeriod>("term");
  const [view, setView] = useState<"teachers" | "students">(teachers ? "teachers" : "students");
  const delivery = useTeacherDelivery(period);
  const attendance = useStudentAttendance(period);
  const state = loadState(true, view === "teachers" ? delivery.query : attendance.query);
  const meta = delivery.meta ?? attendance.meta;
  const suffix = `${period}-${meta?.from ?? ""}`;

  const t = delivery.rows.reduce((a, r) => ({ due: a.due + r.due, held: a.held + r.held, notHeld: a.notHeld + r.not_held, taught: a.taught + r.minutes_taught, planned: a.planned + r.minutes_planned }), { due: 0, held: 0, notHeld: 0, taught: 0, planned: 0 });
  const late = delivery.rows.filter((r) => r.average_late_minutes != null);
  const avgLate = late.length ? late.reduce((s, r) => s + r.average_late_minutes! * r.held, 0) / Math.max(1, late.reduce((s, r) => s + r.held, 0)) : null;
  const seats = attendance.rows.reduce((a, r) => ({ expected: a.expected + r.expected, attended: a.attended + r.attended }), { expected: 0, attended: 0 });
  const trend = (delivery.meta?.trend ?? []).map((w) => ({ label: fmtDate(w.week), held: w.held, missed: w.not_held }));

  return (
    <div className="space-y-4">
      <PeriodTabs value={period} onChange={setPeriod} termLabel={termLabel} />
      {meta && (
        <p className="text-sm text-muted-foreground">
          {fmtDateLong(meta.from)} – {fmtDateLong(meta.to)}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Classes held" value={`${t.held} / ${t.due}`} icon={CalendarCheck2} hint={t.due ? `${Math.round((t.held / t.due) * 100)}% delivered` : "None due"} />
        <StatCard label="Not held" value={t.notHeld} icon={CalendarX2} hint="Scheduled but never started" />
        <StatCard label="Avg start delay" value={fmtMinutes(avgLate)} icon={AlarmClock} hint={`On time = within ${delivery.meta?.on_time_minutes ?? 5} min`} />
        <StatCard label="Time taught" value={fmtMinutes(t.taught)} icon={Timer} hint={t.planned ? `Planned ${fmtMinutes(t.planned)}` : undefined} />
        <StatCard label="Student attendance" value={pct(seats.expected ? (seats.attended / seats.expected) * 100 : null)} icon={Users} hint={`${seats.attended} of ${seats.expected} seats`} />
      </div>
      {trend.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Classes held vs not held</CardTitle>
            <CardDescription>Per week</CardDescription>
          </CardHeader>
          <CardContent>
            <UsageChart data={trend} series={[{ key: "held", label: "Held", color: "var(--chart-2)" }, { key: "missed", label: "Not held", color: "var(--chart-5)" }]} stacked height={220} />
          </CardContent>
        </Card>
      )}
      <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
        <TabsList variant="line">
          {teachers && <TabsTrigger value="teachers">Teachers ({delivery.rows.length})</TabsTrigger>}
          <TabsTrigger value="students">Students ({attendance.rows.length})</TabsTrigger>
        </TabsList>
      </Tabs>
      {state.pending ? (
        <PageLoading state={state} />
      ) : view === "teachers" ? (
        <DataTable
          rows={delivery.rows.map((r) => ({ ...r, id: r.teacher.id }))}
          search={(r) => r.teacher.name}
          initialSort={{ key: "delivery", dir: "asc" }}
          emptyTitle="No classes were due in this period"
          toolbar={
            <ExportButton
              filename={`teacher-live-delivery-${suffix}`}
              header={["Teacher", "Classes due", "Held", "Not held", "Cancelled", "Delivered %", "On time %", "Avg start delay (min)", "Minutes taught", "Minutes planned", "Student attendance %"]}
              rows={() => delivery.rows.map((r) => [r.teacher.name, r.due, r.held, r.not_held, r.cancelled, r.delivery_rate ?? "", r.on_time_rate ?? "", r.average_late_minutes ?? "", r.minutes_taught, r.minutes_planned, r.attendance_rate ?? ""])}
            />
          }
          columns={[
            { key: "teacher", header: "Teacher", sort: (r) => r.teacher.name, cell: (r) => <span className="font-medium" data-no-translate>{r.teacher.name}</span> },
            { key: "held", header: "Held", sort: (r) => r.held, cell: (r) => <span className="tabular-nums">{r.held} / {r.due}</span> },
            { key: "missed", header: "Not held", sort: (r) => r.not_held, cell: (r) => <span className={cn("tabular-nums", r.not_held > 0 && "font-semibold text-red-700 dark:text-red-400")}>{r.not_held}</span> },
            { key: "delivery", header: "Delivered", sort: (r) => r.delivery_rate ?? 101, cell: (r) => <RateBar value={r.delivery_rate} /> },
            { key: "ontime", header: "On time", sort: (r) => r.on_time_rate ?? -1, cell: (r) => <span className="tabular-nums">{pct(r.on_time_rate)}</span> },
            { key: "delay", header: "Avg delay", sort: (r) => r.average_late_minutes ?? -1, cell: (r) => <span className="tabular-nums">{fmtMinutes(r.average_late_minutes)}</span> },
            { key: "taught", header: "Time taught", sort: (r) => r.minutes_taught, cell: (r) => <span className="whitespace-nowrap tabular-nums">{fmtMinutes(r.minutes_taught)} <span className="text-xs text-muted-foreground">/ {fmtMinutes(r.minutes_planned)}</span></span> },
            { key: "att", header: "Student attendance", sort: (r) => r.attendance_rate ?? -1, cell: (r) => <span className="tabular-nums">{pct(r.attendance_rate)}</span> },
          ]}
        />
      ) : (
        <DataTable
          rows={attendance.rows.map((r) => ({ ...r, id: r.student.id }))}
          search={(r) => `${r.student.name} ${r.student.student_number}`}
          initialSort={{ key: "rate", dir: "asc" }}
          pageSize={20}
          emptyTitle="No attendance in this period"
          toolbar={
            <ExportButton
              filename={`student-live-attendance-${suffix}`}
              header={["Student", "Student ID", "Classes held", "Attended", "Late", "Attendance %", "Total time (min)", "Avg per class attended (min)", "Avg share of class %", "Avg per week (min)"]}
              rows={() => attendance.rows.map((r) => [r.student.name, r.student.student_number, r.expected, r.attended, r.late, r.attendance_rate ?? "", r.minutes, r.average_minutes ?? "", r.average_share ?? "", r.minutes_per_week])}
            />
          }
          columns={[
            {
              key: "student",
              header: "Student",
              sort: (r) => r.student.name,
              cell: (r) => (
                <div>
                  <p className="font-medium" data-no-translate>
                    {r.student.name}
                  </p>
                  <p className="text-xs text-muted-foreground" data-no-translate>
                    {r.student.student_number}
                  </p>
                </div>
              ),
            },
            { key: "att", header: "Attended", sort: (r) => r.attended, cell: (r) => <span className="tabular-nums">{r.attended} / {r.expected}{r.late ? <span className="text-xs text-muted-foreground"> · {r.late} late</span> : null}</span> },
            { key: "rate", header: "Attendance", sort: (r) => r.attendance_rate ?? -1, cell: (r) => <RateBar value={r.attendance_rate} /> },
            { key: "total", header: "Total time", sort: (r) => r.minutes, cell: (r) => <span className="tabular-nums">{fmtMinutes(r.minutes)}</span> },
            { key: "avg", header: "Avg per class", sort: (r) => r.average_minutes ?? -1, cell: (r) => <span className="tabular-nums">{fmtMinutes(r.average_minutes)}{r.attended > 0 && r.average_share != null && <span className="text-xs text-muted-foreground"> · {Math.round(r.average_share)}% of class</span>}</span> },
            { key: "week", header: "Avg per week", sort: (r) => r.minutes_per_week, cell: (r) => <span className="tabular-nums">{fmtMinutes(r.minutes_per_week)}</span> },
          ]}
        />
      )}
    </div>
  );
}

/** A student's own attendance for the week, month, term or semester, and year. */
export function ApiStudentLiveSummary() {
  const termLabel = useTermLabel();
  const week = useStudentAttendance("week");
  const month = useStudentAttendance("month");
  const term = useStudentAttendance("term");
  const year = useStudentAttendance("year");
  const cols = [
    { key: "week", label: "This week", r: week.rows[0] },
    { key: "month", label: "This month", r: month.rows[0] },
    { key: "term", label: termLabel, r: term.rows[0] },
    { key: "year", label: "Academic year", r: year.rows[0] },
  ];
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>My live class attendance</CardTitle>
        <CardDescription>Recorded automatically each time you join and leave a live class.</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cols.map(({ key, label, r }) => (
          <div key={key} className="rounded-lg border p-3">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
            {r ? (
              <>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{pct(r.attendance_rate)}</p>
                <p className="text-xs text-muted-foreground">
                  {r.attended} of {r.expected} classes{r.late ? ` · ${r.late} late` : ""}
                </p>
                <p className="mt-2 text-sm tabular-nums">{fmtMinutes(r.minutes)} in class</p>
                <p className="text-xs text-muted-foreground">Avg {fmtMinutes(r.average_minutes)} per class</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">No classes yet</p>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/** One class's report: was it held and on time, its parts and breaks, and each student's time in the room. */
export function ApiClassReportPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useCurrentUser();
  const now = useNow(60_000);
  const { live, query: liveQuery } = useLiveClass(id, 60_000);
  const { report, query } = useClassReport(id);
  const state = loadState(true, query);
  if (state.pending || liveQuery.isPending) return <PageLoading state={state} />;
  if (!report || !live)
    return <EmptyState title="Report not available" description="Only the class's teacher and school staff see its report." action={<Button onClick={() => router.back()}>Go back</Button>} className="mt-10" />;

  const present = report.students.filter((s) => s.status === "present" || s.status === "late").length;
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Live classes", href: `${livePageFor(me?.portal)}?tab=reports` }, { label: "Class report" }]}
        title={<span data-no-translate>{live.title}</span>}
        description={
          <span data-no-translate>
            {live.subject} — {live.class} · {live.teacher} · {fmtDateTime(report.scheduled_at)}
          </span>
        }
      />
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard label="Started" value={report.started_at ? fmtTime(report.started_at) : "Not held"} icon={CalendarClock} hint={report.late_start_minutes == null ? undefined : report.late_start_minutes <= 5 ? "On time" : `${Math.round(report.late_start_minutes)} min late`} />
          <StatCard label="Ended" value={report.ended_at ? fmtTime(report.ended_at) : "—"} icon={AlarmClock} />
          <StatCard label="Time taught" value={fmtMinutes(report.minutes_taught)} icon={Timer} hint={`Planned ${fmtMinutes(report.planned_minutes)}`} />
          <StatCard label="Students present" value={`${present} / ${report.students.length}`} icon={Users} />
        </div>
        {(report.parts.length > 1 || report.breaks.length > 0 || report.breakouts.length > 0) && (
          <Card>
            <CardContent className="flex flex-wrap gap-x-8 gap-y-3 pt-6 text-sm">
              {report.parts.length > 1 && (
                <div>
                  <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Parts of this lesson</p>
                  <div className="flex flex-wrap gap-2">
                    {report.parts.map((p) =>
                      p.id === id ? (
                        <span key={p.id} className="rounded-md bg-primary px-2 py-0.5 text-primary-foreground">
                          Part {p.part}
                        </span>
                      ) : (
                        <Link key={p.id} href={`/live-report/${p.id}`} className="rounded-md border px-2 py-0.5 hover:bg-muted">
                          Part {p.part} · {fmtDate(p.scheduled_at)}
                        </Link>
                      ),
                    )}
                  </div>
                </div>
              )}
              {report.breaks.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Breaks</p>
                  <p className="tabular-nums">{report.breaks.map((b) => `${fmtTime(b.from)} – ${fmtTime(b.to)}`).join(", ")}</p>
                </div>
              )}
              {report.breakouts.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Breakout rooms</p>
                  <p className="tabular-nums">{report.breakouts.map((b) => `${fmtTime(b.from)} – ${fmtTime(b.to)} (${b.groups} groups)`).join(", ")}</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}
        <DataTable
          rows={report.students}
          search={(s) => s.name}
          initialSort={{ key: "name", dir: "asc" }}
          pageSize={50}
          emptyTitle="No students in this class"
          toolbar={
            <ExportButton
              filename={`live-class-report-${fmtDate(report.scheduled_at)}`}
              header={["Student", "Status", "Minutes", "Joined and left"]}
              rows={() => report.students.map((s) => [s.name, s.status, s.minutes, s.stretches.map((x) => `${fmtTime(x.from)}-${fmtTime(x.to)}`).join("; ")])}
            />
          }
          columns={[
            { key: "name", header: "Student", sort: (s) => s.name, cell: (s) => <span className="font-medium" data-no-translate>{s.name}</span> },
            { key: "status", header: "Status", sort: (s) => s.status, cell: (s) => <StatusBadge status={s.status === "not_joined" ? "pending" : s.status}>{STATUS_LABEL[s.status] ?? s.status}</StatusBadge> },
            { key: "minutes", header: "Time in class", sort: (s) => s.minutes, cell: (s) => <span className="tabular-nums">{fmtMinutes(s.minutes)}</span> },
            { key: "timeline", header: "Timeline", className: "w-[40%]", cell: (s) => <Timeline report={report} stretches={s.stretches} now={now} /> },
          ]}
        />
      </div>
    </>
  );
}

const STATUS_LABEL: Record<string, string> = { present: "Present", late: "Late", absent: "Absent", excused: "Excused", not_joined: "Not joined" };

/** When the student was in the room, across the class from its start to its end, with the breaks shaded. */
function Timeline({ report, stretches, now }: { report: ClassReport; stretches: { from: string; to: string }[]; now: number }) {
  if (!report.started_at) return <span className="text-muted-foreground">—</span>;
  const from = Date.parse(report.started_at);
  const to = Math.max(from + 60_000, report.ended_at ? Date.parse(report.ended_at) : now);
  const at = (iso: string) => ((Math.min(to, Math.max(from, Date.parse(iso))) - from) / (to - from)) * 100;
  return (
    <div className="relative h-3 min-w-40 overflow-hidden rounded-full bg-muted" title={stretches.map((x) => `${fmtTime(x.from)} – ${fmtTime(x.to)}`).join(", ")}>
      {report.breaks.map((b, i) => (
        <span key={`b${i}`} className="absolute inset-y-0 bg-amber-500/30" style={{ left: `${at(b.from)}%`, width: `${at(b.to) - at(b.from)}%` }} />
      ))}
      {stretches.map((x, i) => (
        <span key={i} className="absolute inset-y-0 rounded-full bg-emerald-500" style={{ left: `${at(x.from)}%`, width: `${Math.max(0.5, at(x.to) - at(x.from))}%` }} />
      ))}
    </div>
  );
}
