"use client";

import { useMemo } from "react";
import { Activity, BookOpen, ClipboardCheck, NotebookPen, School, UserCheck, Users, UserSquare2, Video, Gauge } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/dashboard/stat-card";
import { ActivityChart, DonutChart, ChartLegend, CHART_COLORS, UsageChart } from "@/components/dashboard/charts";
import { dailySeries, monthlySeries, weeklyActivity, type Aggregate } from "@/lib/analytics";
import { fmtCompact, fmtNumber, hashString, rng } from "@/lib/helpers";

/** Real series from the server's daily rollups. Demo pages leave this out and keep the synthetic charts. */
export type LiveAnalytics = {
  daily: { date: string; label: string; value: number }[];
  monthly: { label: string; value: number }[];
  weekly: { label: string; lessons: number; submissions: number; liveAttendance: number }[];
  dau: number;
  mau: number;
  submissions: number;
  courseActivity: number;
  liveUsage: number;
  studentActivity: number;
  teacherActivity: number;
  bands: { name: string; value: number }[];
};

/**
 * Shared analytics body for national / regional / district / school scopes
 * (spec sections 43–49). `scopeKey` seeds the synthetic time series so each scope has
 * its own stable shape. `live` replaces those series with the server's figures.
 */
export function ScopeAnalytics({ scopeKey, agg, breakdown, breakdownTitle, showSchools = true, live }: { scopeKey: string; agg: Aggregate; breakdown?: React.ReactNode; breakdownTitle?: string; showSchools?: boolean; live?: LiveAnalytics }) {
  const r = rng(hashString(scopeKey));
  const dau = useMemo(() => live?.daily ?? dailySeries(scopeKey, (agg.activeStudents + agg.activeTeachers) * 0.62), [scopeKey, agg, live]);
  const mau = useMemo(() => live?.monthly ?? monthlySeries(scopeKey, (agg.students + agg.teachers) * 0.84), [scopeKey, agg, live]);
  const weekly = useMemo(() => live?.weekly ?? weeklyActivity(scopeKey, agg.students * 0.9), [scopeKey, agg, live]);
  const studentActivity = live?.studentActivity ?? (agg.students ? (agg.activeStudents / agg.students) * 100 : 0);
  const teacherActivity = live?.teacherActivity ?? (agg.teachers ? (agg.activeTeachers / agg.teachers) * 100 : 0);
  const liveUsage = live?.liveUsage ?? Math.min(96, 55 + r.next() * 35);
  const submissions = live?.submissions ?? Math.round(agg.assignments * agg.students / Math.max(1, agg.teachers) * 0.7);
  const courseViews = live?.courseActivity ?? Math.round(agg.activeStudents * 23.4);
  const engagement = live?.bands ?? [
    { name: "Highly engaged", value: Math.round(agg.activeStudents * 0.46) },
    { name: "Engaged", value: Math.round(agg.activeStudents * 0.54) },
    { name: "At risk", value: Math.round((agg.students - agg.activeStudents) * 0.6) },
    { name: "Inactive", value: Math.round((agg.students - agg.activeStudents) * 0.4) },
  ];

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {showSchools && <StatCard label="Schools" value={fmtNumber(agg.schools)} icon={School} hint={`${fmtNumber(agg.activeSchools)} active`} />}
        <StatCard label="Students" value={fmtNumber(agg.students)} icon={Users} tone="green" />
        <StatCard label="Teachers" value={fmtNumber(agg.teachers)} icon={UserSquare2} tone="violet" />
        <StatCard label="Monthly Active Users" value={fmtCompact(live?.mau ?? mau[mau.length - 1]!.value)} icon={Activity} tone="teal" trend={live ? undefined : 5.4} />
        <StatCard label="Daily Active Users" value={fmtCompact(live?.dau ?? dau[dau.length - 1]!.value)} icon={UserCheck} tone="blue" />
        <StatCard label="Live Classes" value={fmtNumber(agg.liveClasses)} icon={Video} tone="rose" />
        <StatCard label="Course Activity" value={fmtCompact(courseViews)} icon={BookOpen} hint={live ? "lesson completions this month" : "lesson views this month"} />
        <StatCard label="Assessment Activity" value={fmtCompact(agg.quizzes + agg.assignments)} icon={ClipboardCheck} tone="amber" hint="assessments created" />
        <StatCard label="Assignment Submissions" value={fmtCompact(submissions)} icon={NotebookPen} tone="violet" />
        <StatCard label="Average Engagement" value={`${agg.engagement}%`} icon={Gauge} tone="green" hint="students active in 7 days" />
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Daily active users</CardTitle>
            <CardDescription>Last 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityChart data={dau} series={[{ key: "value", label: "Active users" }]} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Usage rates</CardTitle>
            <CardDescription>Share of people active this week</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {[
              { label: "Student activity", value: studentActivity },
              { label: "Teacher activity", value: teacherActivity },
              { label: "Live class usage", value: liveUsage },
            ].map((m) => (
              <div key={m.label}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span>{m.label}</span>
                  <span className="font-semibold tabular-nums">{m.value.toFixed(0)}%</span>
                </div>
                <Progress value={m.value} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Learning activity by week</CardTitle>
            <CardDescription>Lesson completions, assignment submissions and live-class attendance this session</CardDescription>
          </CardHeader>
          <CardContent>
            <UsageChart
              data={weekly}
              series={[
                { key: "lessons", label: "Lesson completions" },
                { key: "submissions", label: "Submissions" },
                { key: "liveAttendance", label: "Live attendance" },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Student engagement</CardTitle>
            <CardDescription>By activity over the last 30 days</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <DonutChart data={engagement} centerLabel="students" height={180} />
            <ChartLegend items={engagement.map((e, i) => ({ label: e.name, color: CHART_COLORS[i]!, value: fmtNumber(e.value) }))} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Monthly active users</CardTitle>
          <CardDescription>{live ? "Last 12 months" : "Last 12 months — dips reflect school holidays"}</CardDescription>
        </CardHeader>
        <CardContent>
          <ActivityChart data={mau} series={[{ key: "value", label: "MAU", color: "var(--chart-2)" }]} height={220} />
        </CardContent>
      </Card>

      {breakdown && (
        <Card>
          <CardHeader>
            <CardTitle>{breakdownTitle}</CardTitle>
          </CardHeader>
          <CardContent>{breakdown}</CardContent>
        </Card>
      )}
    </div>
  );
}
