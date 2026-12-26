"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { SessionBanner } from "@/components/academic/session-banner";
import { PageLoading } from "@/components/api/load-state";
import { GradePill, PerformanceBars, PerformanceBreakdown } from "@/components/assessment/gradebook";
import { useStudentData } from "@/lib/student";
import { countsInWindow, studentPerformance } from "@/lib/queries";
import { useGrading } from "@/lib/sources/grading";
import { useMyBadges } from "@/lib/sources/badges";
import { teacherName, useScope } from "@/lib/session";
import { fmtDate } from "@/lib/helpers";
import { usesApi } from "@/lib/api/mode";
import { gradeAssessment, gradeSubmission, useApiGrades, windowOf } from "@/lib/api/gradebook";
import { loadState } from "@/lib/sources/load";
import { useMyReportCards } from "@/lib/api/report-cards";
import { useMyCertificates } from "@/lib/api/certificates";
import { LinkButton } from "@/components/common/link-button";
import { fmtScore } from "@/components/report-cards/report-card-document";

/** Student grades (spec section 64 screen 40). */
export default function StudentGradesPage() {
  return usesApi("school") ? <ServerGrades /> : <DemoGrades />;
}

/** The average of the subjects that have graded work, with its grade. */
function OverallCard({ overall }: { overall: number }) {
  const { grade } = useGrading();
  return (
    <Card className="mb-4">
      <CardContent className="flex flex-wrap items-center gap-4">
        <div className="flex-1">
          <p className="text-sm text-muted-foreground">Overall average</p>
          <p className="text-3xl font-semibold tabular-nums">{overall.toFixed(1)}%</p>
        </div>
        <div className="text-right">
          <GradePill percent={overall} />
          <p className="mt-1 text-xs text-muted-foreground">{grade(overall).remark}</p>
        </div>
      </CardContent>
    </Card>
  );
}

const average = (values: (number | null)[]) => {
  const graded = values.filter((v): v is number => v != null);
  return graded.length ? graded.reduce((a, v) => a + v, 0) / graded.length : null;
};

/** The same page on the server: the courses, the work that counts in each and the scores come from GET learn/grades. */
function ServerGrades() {
  const { schoolId, sessionId } = useScope();
  const q = useApiGrades(schoolId, sessionId);
  const state = loadState(true, q);
  if (state.pending || state.error || !q.data) return <PageLoading state={state} />;
  const me = "me";
  const rows = q.data.map((r) => {
    const window = windowOf(r);
    const assessments = r.assessments.map((a) => gradeAssessment(schoolId!, sessionId!, r.course.id, a));
    // Every score here is the signed-in student's own.
    const submissions = r.scores.map((x) => ({ ...gradeSubmission(x), studentId: me }));
    const items = assessments
      .filter((a) => countsInWindow(a.dueDate, window))
      .map((a) => ({ a, sub: submissions.find((x) => x.assessmentId === a.id) }))
      .sort((x, y) => x.a.dueDate.localeCompare(y.a.dueDate));
    return { r, window, items, perf: studentPerformance(me, assessments, submissions, window) };
  });
  const overall = average(rows.map((x) => x.perf.overall));

  return (
    <>
      <PageHeader title="Grades" />
      <SessionBanner />
      <MyReportCards />
      <MyBadgesCount />
      <MyCertificatesCount />
      {overall != null && <OverallCard overall={overall} />}
      {rows.length === 0 && <EmptyState title="No subjects this session" />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ r, window, items, perf }) => (
          <Card key={`${r.course.id}:${r.until ?? ""}`}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ background: r.course.subject_color }} />
                {r.course.subject_name}
                {perf.overall != null && <span className="ml-auto flex items-center gap-2 text-base tabular-nums">{perf.overall.toFixed(0)}% <GradePill percent={perf.overall} /></span>}
              </CardTitle>
              <CardDescription>
                {r.course.teacher_name}
                {window?.until ? ` · ${r.course.class_name}, until ${fmtDate(window.until)}` : window?.from ? ` · from ${fmtDate(window.from)}` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <PerformanceBars perf={perf} />
              <ul className="divide-y border-t text-sm">
                {items.map(({ a, sub }) => (
                  <li key={a.id} className="flex items-center gap-2 py-1.5">
                    <span className="min-w-0 flex-1 truncate">{a.title}</span>
                    <span className="text-xs text-muted-foreground">{fmtDate(a.dueDate)}</span>
                    <span className="w-14 text-right tabular-nums">{sub?.score != null ? `${sub.score}/${a.totalMarks}` : sub ? "…" : "—"}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}

/** The student's published report cards (spec section 38.3), newest first; shown once there is one. */
function MyReportCards() {
  const { schoolId } = useScope();
  const q = useMyReportCards(schoolId);
  if (!q.data?.length) return null;
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>Report cards</CardTitle>
        <CardDescription>Open one to read or print it.</CardDescription>
      </CardHeader>
      <CardContent className="divide-y">
        {q.data.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2 py-2">
            <div className="min-w-0 flex-1">
              <p className="font-medium" data-no-translate>
                {c.session}
              </p>
              <p className="text-xs text-muted-foreground">
                <span data-no-translate>{c.class_name ?? ""}</span>
                {c.average != null ? ` · Average ${fmtScore(c.average)}%` : ""}
              </p>
            </div>
            <LinkButton href={`/report-cards/${c.id}`} size="sm" variant="outline">
              Open
            </LinkButton>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/** How many certificates the student has, with the way to them (spec section 38.4). */
function MyCertificatesCount() {
  const { schoolId } = useScope();
  const q = useMyCertificates(schoolId);
  const n = q.data?.length ?? 0;
  if (n === 0) return null;
  return (
    <Card className="mb-4">
      <CardContent className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm">{n === 1 ? "You have 1 certificate." : `You have ${n} certificates.`}</p>
        <LinkButton href="/student/certificates" size="sm" variant="outline">
          Certificates
        </LinkButton>
      </CardContent>
    </Card>
  );
}

/** How many badges the student has, with the way to them (spec section 38.6). */
function MyBadgesCount() {
  const n = useMyBadges().badges.length;
  if (n === 0) return null;
  return (
    <Card className="mb-4">
      <CardContent className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm">{n === 1 ? "You have 1 badge." : `You have ${n} badges.`}</p>
        <LinkButton href="/student/badges" size="sm" variant="outline">
          Badges
        </LinkButton>
      </CardContent>
    </Card>
  );
}

function DemoGrades() {
  const s = useStudentData();
  const { d } = s;
  if (!s.student) return null;
  const rows = [
    ...s.courses.map((c) => ({ c, window: s.windowOf(c) })),
    // A class the student moved out of this session: its marks from before the move (spec section 22.5).
    ...s.pastCourses.map((p) => ({ c: p.course, window: p.window })),
  ].map(({ c, window }) => ({ c, window, perf: studentPerformance(s.student!.id, d.assessments.filter((a) => a.courseId === c.id), d.submissions, window) }));
  const overall = average(rows.map((r) => r.perf.overall));

  return (
    <>
      <PageHeader title="Grades" />
      <SessionBanner />
      <MyBadgesCount />
      {overall != null && <OverallCard overall={overall} />}
      {rows.length === 0 && <EmptyState title="No subjects this session" />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ c, window, perf }) => {
          const items = d.assessments
            .filter((a) => a.courseId === c.id && a.status !== "draft" && countsInWindow(a.dueDate, window))
            .map((a) => ({ a, sub: d.submissions.find((x) => x.assessmentId === a.id && x.studentId === s.student!.id) }))
            .sort((x, y) => x.a.dueDate.localeCompare(y.a.dueDate));
          return (
            <Card key={`${c.id}:${window?.until ?? ""}`}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ background: d.byId.subject.get(c.subjectId)?.color }} />
                  {d.byId.subject.get(c.subjectId)?.name}
                  {perf.overall != null && <span className="ml-auto flex items-center gap-2 text-base tabular-nums">{perf.overall.toFixed(0)}% <GradePill percent={perf.overall} /></span>}
                </CardTitle>
                <CardDescription>
                  {teacherName(d.byId.teacher.get(c.teacherId))}
                  {window?.until ? ` · ${d.byId.class.get(c.classId)?.name}, until ${fmtDate(window.until)}` : window?.from ? ` · from ${fmtDate(window.from)}` : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <PerformanceBreakdown studentId={s.student!.id} course={c} data={d} />
                <ul className="divide-y border-t text-sm">
                  {items.map(({ a, sub }) => (
                    <li key={a.id} className="flex items-center gap-2 py-1.5">
                      <span className="min-w-0 flex-1 truncate">{a.title}</span>
                      <span className="text-xs text-muted-foreground">{fmtDate(a.dueDate)}</span>
                      <span className="w-14 text-right tabular-nums">{sub?.score != null ? `${sub.score}/${a.totalMarks}` : sub ? "…" : "—"}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
