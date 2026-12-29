"use client";

import Link from "next/link";
import { Activity, AlertTriangle, ArrowRight, BookMarked, BookOpen, CalendarClock, ClipboardCheck, Clock, Globe, HardDrive, Hourglass, Layers, MessagesSquare, NotebookPen, Plus, Rocket, School, Upload, UserCheck, Users, UserSquare2 } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { StatusBadge } from "@/components/common/status-badge";
import { SchoolLogo } from "@/components/common/user-avatar";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { StatCard } from "@/components/dashboard/stat-card";
import { ActivityChart, UsageChart } from "@/components/dashboard/charts";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { SessionBanner } from "@/components/academic/session-banner";
import { LiveNowBanner } from "@/components/classroom/live-now-banner";
import { AverageMark, GradePill } from "@/components/assessment/gradebook";
import { LatestAnnouncements } from "@/components/announcements/announcements";
import { MasteryCard } from "@/components/flashcards/mastery";
import { MoocRecommendationsCard, useMoocRecommendations } from "@/components/student/mooc-recommendations";
import { dayLabel, monthLabel, useApiPlatformOverview, useApiRecentActivity, useApiSchoolOverview, useApiTeaching, type ApiPlatformOverview } from "@/lib/api/dashboards";
import { labelWord } from "@/lib/data/geography";
import { loadState } from "@/lib/sources/load";
import { useAnnouncements } from "@/lib/api/announcements";
import { useApiDecks } from "@/lib/api/flashcards";
import { myMarks, useApiGrades } from "@/lib/api/gradebook";
import { useForums } from "@/lib/sources/forums";
import { useLearningSource } from "@/lib/sources/learning";
import { useStudentWork } from "@/lib/sources/student-work";
import { useCurrentUser, useScope, useTenant } from "@/lib/session";
import { fmtAgo, fmtBytes, fmtCompact, fmtNumber, greeting, plural } from "@/lib/helpers";

/**
 * The role dashboards on the platform's server (cp spec sections 9.2, 12, 14,
 * 28 and 30). Everything shown is real; cards for what the server doesn't do
 * yet (live classes, attendance) are left out rather than filled with
 * sample figures.
 */

const firstName = (name: string | undefined) => name?.split(" ")[0] ?? "";
const activePerDay = (daily: ApiPlatformOverview["daily"], who: "all" | "students" = "all") =>
  daily.map((d) => ({ label: dayLabel(d.date), value: who === "students" ? d.students : d.students + d.teachers + d.others }));

type PendingSchool = ApiPlatformOverview["pending"][number];

/** A school with no academic session yet has nothing to show: say so instead of loading for ever. */
function NoSession({ admin }: { admin?: boolean }) {
  const { school } = useTenant();
  if (!admin && school?.kind === "vacation") return <EmptyState title="No batch yet" description="Your vacation classes show here once a batch starts." />;
  return (
    <EmptyState
      title="No academic session yet"
      description={admin ? "Add the school year and its sessions, then this dashboard fills in." : "Your school hasn't opened an academic session yet."}
      action={admin ? <LinkButton href="/school/academic-sessions">Academic Sessions</LinkButton> : undefined}
    />
  );
}

function SchoolLine({ school, children }: { school: PendingSchool; children: React.ReactNode }) {
  return (
    <Link href={`/super-admin/schools/${school.id}`} className="flex items-center gap-3 rounded-lg p-1 hover:bg-muted">
      <SchoolLogo name={school.name} color={school.logo_color} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{school.name}</p>
        <p className="truncate text-xs text-muted-foreground">{[school.district, school.region].filter(Boolean).join(", ")}</p>
      </div>
      {children}
    </Link>
  );
}

// ------------------------------------------------------------------ Super Administrator

export function ServerPlatformDashboard() {
  const me = useCurrentUser();
  const q = useApiPlatformOverview();
  const activity = useApiRecentActivity(null);
  const o = q.data;
  if (!o) return <PageLoading state={loadState(true, q)} />;
  const countries = o.countries.filter((c) => c.active_schools > 0);
  const lastMonth = o.monthly[o.monthly.length - 1]?.value ?? 0;

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${firstName(me?.user.name)}`}
        description="Platform overview across every school, region and district."
        actions={
          me?.can("schools.create") && (
            <LinkButton href="/super-admin/schools/new">
              <Plus /> Add School
            </LinkButton>
          )
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Countries" value={fmtNumber(countries.length)} icon={Globe} tone="amber" hint={countries.map((c) => c.code).join(" · ")} />
        <StatCard label="Schools" value={fmtNumber(o.schools.total)} icon={School} hint={`${fmtNumber(o.schools.active)} active`} href="/super-admin/schools" />
        <StatCard label="Students" value={fmtNumber(o.students)} icon={Users} tone="green" />
        <StatCard label="Teachers" value={fmtNumber(o.teachers)} icon={UserSquare2} tone="violet" />
        <StatCard label="Active Users" value={fmtNumber(o.active_users)} icon={UserCheck} tone="teal" hint="active in the last 7 days" />
      </section>
      <section className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Courses" value={fmtCompact(o.courses)} icon={BookOpen} tone="blue" href="/super-admin/content" />
        <StatCard label="Assessments" value={fmtCompact(o.assessments)} icon={ClipboardCheck} tone="amber" />
        <StatCard label="Assignments" value={fmtCompact(o.assignments)} icon={NotebookPen} tone="violet" />
        <StatCard label="Platform Storage" value={fmtBytes(o.storage_bytes)} icon={HardDrive} tone="teal" />
        <StatCard label="Monthly Active Users" value={fmtCompact(lastMonth)} icon={Activity} tone="green" hint="this month" />
      </section>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Daily active users</CardTitle>
            <CardDescription>Students, teachers and school staff who used the platform, last 30 days.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityChart data={activePerDay(o.daily)} series={[{ key: "value", label: "Active users" }]} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent platform activity</CardTitle>
            <CardAction>
              <Link href="/super-admin/audit-logs" className="text-xs text-primary hover:underline">
                Audit logs
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <RecentActivity logs={activity.data ?? []} limit={7} />
          </CardContent>
        </Card>
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Students by country</CardTitle>
            <CardDescription>Enrolled students in each country the platform serves.</CardDescription>
          </CardHeader>
          <CardContent>
            {o.countries.length === 0 ? (
              <EmptyState title="No schools yet" description="Add the first school to see figures here." />
            ) : (
              <UsageChart data={o.countries.map((c) => ({ label: c.name, students: c.students }))} series={[{ key: "students", label: "Students" }]} layout="vertical" height={Math.max(200, o.countries.length * 70)} />
            )}
          </CardContent>
        </Card>
        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Monthly active users</CardTitle>
              <CardDescription>Last 12 months</CardDescription>
            </CardHeader>
            <CardContent>
              <ActivityChart data={o.monthly.map((m) => ({ label: monthLabel(m.month), value: m.value }))} series={[{ key: "value", label: "MAU", color: "var(--chart-2)" }]} height={170} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Awaiting activation</CardTitle>
              <CardDescription>{`${o.schools.pending} schools pending`}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {o.pending.slice(0, 4).map((s) => (
                <SchoolLine key={s.id} school={s}>
                  <StatusBadge status="pending" />
                </SchoolLine>
              ))}
              {o.pending.length === 0 && <p className="text-sm text-muted-foreground">No schools waiting.</p>}
            </CardContent>
          </Card>
        </div>
      </section>
    </>
  );
}

// ------------------------------------------------------------------ Country Administrator

const NEED_LABEL = { pending: "Awaiting activation", profile: "Profile incomplete", no_admin: "No administrator" } as const;

export function ServerCountryDashboard() {
  const me = useCurrentUser();
  const q = useApiPlatformOverview();
  const activity = useApiRecentActivity(null);
  const o = q.data;
  if (!o || !o.country) return <PageLoading state={loadState(true, q)} />;
  const country = o.country;
  const regionWord = labelWord(country.region_label);
  const engagement = o.students ? Math.round((o.active_students / o.students) * 100) : 0;

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${firstName(me?.user.name)}`}
        description={`The schools you look after in ${country.name}: adding them, keeping their details up to date and following how they use the platform.`}
        actions={
          me?.can("schools.create") && (
            <>
              <LinkButton href="/super-admin/schools/new">
                <Plus /> Add School
              </LinkButton>
              <LinkButton href="/super-admin/schools/import" variant="outline">
                <Upload /> Import Schools
              </LinkButton>
            </>
          )
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Schools" value={fmtNumber(o.schools.total)} icon={School} hint={`${fmtNumber(o.schools.active)} active`} href="/super-admin/schools" />
        <StatCard label="Awaiting activation" value={fmtNumber(o.schools.pending)} icon={Clock} tone="amber" href="/super-admin/schools" />
        <StatCard label="Need attention" value={fmtNumber(o.attention_total)} icon={AlertTriangle} tone="rose" hint="awaiting activation or missing details" />
        <StatCard label="Students" value={fmtNumber(o.students)} icon={Users} tone="green" />
        <StatCard label="Teachers" value={fmtNumber(o.teachers)} icon={UserSquare2} tone="violet" />
        <StatCard label="Engagement" value={`${engagement}%`} icon={Activity} tone="teal" hint="students active this week" />
      </section>

      <section className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Schools that need you</CardTitle>
            <CardDescription>Waiting to be activated, or with official details still to fill in.</CardDescription>
          </CardHeader>
          <CardContent>
            {o.attention.length === 0 ? (
              <EmptyState title="Nothing waiting" description={`Every school in ${country.name} is set up.`} />
            ) : (
              <ul className="divide-y">
                {o.attention.map(({ school, needs }) => (
                  <li key={school.id} className="py-1.5">
                    <SchoolLine school={school}>
                      <div className="flex flex-wrap justify-end gap-1">
                        {needs.map((n) => (
                          <StatusBadge key={n} tone={n === "no_admin" ? "red" : "amber"} dot={false}>
                            {NEED_LABEL[n]}
                          </StatusBadge>
                        ))}
                      </div>
                    </SchoolLine>
                  </li>
                ))}
              </ul>
            )}
            {o.attention_total > o.attention.length && (
              <p className="mt-2 text-xs text-muted-foreground">
                {`And ${fmtNumber(o.attention_total - o.attention.length)} more.`}{" "}
                <Link href="/super-admin/schools" className="text-primary hover:underline">
                  See all schools
                </Link>
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardAction>
              <Link href="/super-admin/audit-logs" className="text-xs text-primary hover:underline">
                Audit logs
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            <RecentActivity logs={activity.data ?? []} limit={7} />
          </CardContent>
        </Card>
      </section>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>{`Students by ${regionWord}`}</CardTitle>
          <CardDescription>{`Enrolled students in each ${regionWord} with schools on the platform.`}</CardDescription>
        </CardHeader>
        <CardContent>
          {o.regions.length === 0 ? (
            <EmptyState title="No schools yet" description="Add the first school to see figures here." />
          ) : (
            <UsageChart data={o.regions.map((r) => ({ label: r.name, students: r.students }))} series={[{ key: "students", label: "Students" }]} layout="vertical" height={Math.max(200, o.regions.length * 32)} />
          )}
        </CardContent>
      </Card>
    </>
  );
}

// ------------------------------------------------------------------ School Administrator

export function ServerSchoolDashboard() {
  const me = useCurrentUser();
  const { schoolId, school, sessionId } = useScope();
  const q = useApiSchoolOverview(schoolId, sessionId);
  const activity = useApiRecentActivity(schoolId, !!schoolId);
  // Asked for now, not when its card appears: that would be a second wait.
  useAnnouncements();
  const o = q.data;
  const header = <PageHeader title="School Dashboard" description={`${greeting()}, ${firstName(me?.user.name)}. Here's ${school?.shortName ?? "your school"} at a glance.`} />;
  if (!o)
    return (
      <>
        {header}
        {school && !sessionId ? <NoSession admin /> : <PageLoading state={loadState(!!sessionId, q)} />}
      </>
    );
  const setupDone = [o.programmes, o.classes, o.subjects, o.teachers, o.students, o.enrollments].filter(Boolean).length;

  return (
    <>
      {header}
      <SessionBanner />

      {setupDone < 6 && (
        <Card className="mb-4 border-primary/30 bg-primary/5">
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Rocket className="size-5 text-primary" />
            <div className="flex-1">
              <p className="font-medium">Finish setting up this session</p>
              <p className="text-sm text-muted-foreground">{`${setupDone} of 6 setup steps complete.`}</p>
            </div>
            <LinkButton href="/school/classes">Open classes</LinkButton>
          </CardContent>
        </Card>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Students" value={fmtNumber(o.students)} icon={Users} tone="green" href="/school/students" hint={`${o.students_in_school} active in school`} />
        <StatCard label="Teachers" value={fmtNumber(o.teachers)} icon={UserSquare2} tone="violet" href="/school/teachers" />
        <StatCard label="Classes" value={fmtNumber(o.classes)} icon={Layers} tone="blue" href="/school/classes" />
        <StatCard label="Subjects" value={fmtNumber(o.subjects)} icon={BookMarked} tone="amber" href="/school/subjects" />
        <StatCard label="Active Students" value={fmtNumber(o.active_students)} icon={UserCheck} tone="teal" hint="signed in within 7 days" />
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Student activity</CardTitle>
            <CardDescription>Daily active students, last 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityChart data={activePerDay(o.daily, "students")} series={[{ key: "value", label: "Active students" }]} height={230} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Session at a glance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <div className="mb-1.5 flex justify-between text-sm">
                <span>Average assessment score</span>
                <span className="font-semibold tabular-nums">{o.average_score === null ? "—" : `${o.average_score.toFixed(1)}%`}</span>
              </div>
              <Progress value={o.average_score ?? 0} />
            </div>
            <div className="grid grid-cols-2 gap-3 border-t pt-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Assessments</p>
                <p className="text-lg font-semibold">{o.assessments}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Programmes</p>
                <p className="text-lg font-semibold">{o.programmes}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Enrolments</p>
                <p className="text-lg font-semibold">{fmtNumber(o.enrollments)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Class enrolment</CardTitle>
            <CardDescription>Students per class</CardDescription>
          </CardHeader>
          <CardContent>
            {o.class_fill.length === 0 ? (
              <p className="text-sm text-muted-foreground">No classes in this session yet.</p>
            ) : (
              <UsageChart data={o.class_fill.map((c) => ({ label: c.name, students: c.students }))} series={[{ key: "students", label: "Students" }]} height={240} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent>
            <RecentActivity logs={activity.data ?? []} limit={6} />
          </CardContent>
        </Card>
        <LatestAnnouncements />
      </section>
    </>
  );
}

// ------------------------------------------------------------------ Teacher

export function ServerTeacherDashboard() {
  const me = useCurrentUser();
  const { schoolId, school, sessionId } = useScope();
  const q = useApiTeaching(schoolId, sessionId);
  // Asked for now, not when their cards appear: that would be a second wait.
  useForums();
  useAnnouncements();
  const o = q.data;
  const header = <PageHeader title={`${greeting()}, ${me?.user.name ?? ""}`} description={school?.name} />;
  if (!o)
    return (
      <>
        {header}
        {school && !sessionId ? <NoSession /> : <PageLoading state={loadState(!!sessionId, q)} />}
      </>
    );

  return (
    <>
      {header}
      <SessionBanner />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="My classes" value={o.courses.length} icon={BookOpen} href="/teacher/subjects" />
        <StatCard label="Students" value={o.students} icon={Users} tone="green" />
        <StatCard label="To grade" value={o.to_grade} icon={ClipboardCheck} tone="amber" href="/teacher/assessments" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>My Classes</CardTitle>
            <CardAction>
              <Link href="/teacher/subjects" className="text-xs text-primary hover:underline">
                All subjects
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {o.courses.length === 0 && <p className="text-sm text-muted-foreground">You haven&apos;t been assigned any classes this session.</p>}
            {o.courses.map((c) => (
              <Link key={c.id} href={`/teacher/courses/${c.id}`} className="group rounded-xl border p-4 transition-colors hover:border-primary/40 hover:bg-accent/30">
                <div className="flex items-center gap-2">
                  <span className="h-8 w-1.5 rounded-full" style={{ background: c.subject.color }} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {c.class.name} — {c.subject.name}
                    </p>
                    <p className="text-sm text-muted-foreground">{`${c.students} Students`}</p>
                  </div>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Waiting to be graded</CardTitle>
            <CardDescription>{`${o.to_grade} submissions`}</CardDescription>
          </CardHeader>
          <CardContent>
            {o.waiting.length === 0 ? (
              <p className="text-sm text-muted-foreground">You&apos;re all caught up.</p>
            ) : (
              <ul className="divide-y">
                {o.waiting.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="truncate">
                        <span className="font-medium">{s.student.name}</span> · {s.assessment.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {s.student.school_username ?? s.student.username} · {s.course.title} · {fmtAgo(s.submitted_at)}
                      </p>
                    </div>
                    <LinkButton size="xs" variant="outline" href={`/teacher/assessments/${s.assessment.id}`}>
                      Grade
                    </LinkButton>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <ForumActivity />
        <LatestAnnouncements />
      </div>
    </>
  );
}

/** The teacher's busiest forums, new threads and replies first (spec section 41.3). */
function ForumActivity() {
  const { forums } = useForums();
  const busy = [...forums].filter((f) => f.threads > 0).sort((a, b) => b.unread - a.unread || (b.lastActivity ?? "").localeCompare(a.lastActivity ?? "")).slice(0, 5);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessagesSquare className="size-4" /> Forum activity
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {busy.map((f) => (
          <Link key={f.courseId} href={`/forums/${f.courseId}`} className="flex items-center gap-2 rounded-md p-1.5 text-sm hover:bg-muted">
            <span className="flex-1 truncate">{f.title}</span>
            {f.unread > 0 ? <span className="text-xs font-medium text-primary">{f.unread} new</span> : <span className="text-xs text-muted-foreground">{plural(f.threads, "thread")}</span>}
          </Link>
        ))}
        {busy.length === 0 && <p className="text-sm text-muted-foreground">No forum posts yet.</p>}
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------ Student

/** The student's dashboard from their subjects and their work, which their other pages share. */
export function ServerStudentDashboard() {
  const me = useCurrentUser();
  const { schoolId, school, sessionId } = useScope();
  const learning = useLearningSource();
  const work = useStudentWork();
  const grades = useApiGrades(schoolId, sessionId);
  // Asked for now, not when their cards appear: that would be a second wait.
  useAnnouncements();
  useApiDecks();
  useMoocRecommendations();
  // Part of the heading, so a running class shows while the rest still loads.
  const header = (
    <>
      <PageHeader title={`Welcome Back, ${firstName(me?.user.name) || "Student"}`} />
      <LiveNowBanner />
    </>
  );
  if (school && !sessionId)
    return (
      <>
        {header}
        <NoSession />
      </>
    );
  if (learning.state.pending || learning.state.error)
    return (
      <>
        {header}
        <PageLoading state={learning.state} />
      </>
    );
  // Marks from a class the student has left stay on the Grades page.
  const marks = new Map(grades.data && schoolId && sessionId ? myMarks(grades.data, schoolId, sessionId).filter((x) => !x.r.until).map((x) => [x.r.course.id, x.perf.overall] as const) : []);
  const cont = learning.rows.filter((r) => r.progress.next).sort((a, b) => b.progress.percent - a.progress.percent)[0];
  const due = work.rows.filter((r) => r.state === "todo").sort((a, b) => a.a.dueDate.localeCompare(b.a.dueDate)).slice(0, 4);
  const graded = work.rows.filter((r) => r.score != null).sort((a, b) => b.a.dueDate.localeCompare(a.a.dueDate)).slice(0, 4);

  return (
    <>
      {header}
      <SessionBanner />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 lg:row-span-2">
          <CardHeader>
            <CardTitle>Learning Progress</CardTitle>
            <CardDescription>Lessons you&apos;ve done, and your average mark in each subject</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center gap-4">
              <Progress value={learning.overall} className="flex-1 [&_[data-slot=progress-track]]:h-3" />
              <span className="text-2xl font-semibold tabular-nums">{learning.overall.toFixed(0)}%</span>
            </div>
            {cont?.progress.next && (
              <div className="rounded-xl border bg-accent/40 p-4">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Continue Learning</p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{cont.progress.next.title}</p>
                    <p className="text-sm text-muted-foreground">{cont.subjectName}</p>
                  </div>
                  <LinkButton href={`/learn/${cont.id}/${cont.progress.next.id}`}>
                    Continue <ArrowRight />
                  </LinkButton>
                </div>
              </div>
            )}
            {learning.rows.length === 0 && learning.waiting.length === 0 && <p className="text-sm text-muted-foreground">You aren&apos;t registered for any subjects this session yet.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              {learning.rows.slice(0, 8).map((r) => (
                <Link key={r.id} href={`/learn/${r.id}`} className="rounded-lg border p-3 hover:bg-muted/50">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="size-2.5 rounded-full" style={{ background: r.subjectColor }} />
                    <span className="truncate text-sm font-medium">{r.subjectName}</span>
                    <span className="ml-auto text-xs text-muted-foreground tabular-nums">{r.progress.percent.toFixed(0)}%</span>
                  </div>
                  <Progress value={r.progress.percent} />
                  <AverageMark percent={marks.get(r.id)} schoolId={schoolId ?? undefined} />
                </Link>
              ))}
              {learning.waiting.slice(0, Math.max(0, 8 - learning.rows.length)).map((w) => (
                <div key={w.key} className="rounded-lg border border-dashed p-3">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="size-2.5 rounded-full" style={{ background: w.subjectColor }} />
                    <span className="truncate text-sm font-medium">{w.subjectName}</span>
                  </div>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Hourglass className="size-3 shrink-0" /> Teacher being assigned
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="size-4" /> Due soon
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {due.length === 0 && <p className="text-sm text-muted-foreground">Nothing due. Nice work!</p>}
            {due.map((r) => (
              <Link key={r.id} href={`/student/assessments/${r.id}`} className="flex items-center gap-3 rounded-lg border p-2.5 hover:bg-muted/50">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.a.title}</p>
                  <p className="text-xs text-muted-foreground">{r.subjectName}</p>
                </div>
                <span className="text-xs whitespace-nowrap text-amber-700 dark:text-amber-300">due {fmtAgo(r.a.dueDate)}</span>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent grades</CardTitle>
            <CardAction>
              <Link href="/student/grades" className="text-xs text-primary hover:underline">
                All grades
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-2">
            {graded.length === 0 && <p className="text-sm text-muted-foreground">No grades yet.</p>}
            {graded.map((r) => (
              <div key={r.id} className="flex items-center gap-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.a.title}</p>
                  <p className="text-xs text-muted-foreground">{r.subjectName}</p>
                </div>
                <span className="tabular-nums">
                  {r.score}/{r.a.totalMarks}
                </span>
                <GradePill percent={(r.score! / (r.a.totalMarks || 1)) * 100} schoolId={schoolId ?? undefined} />
              </div>
            ))}
          </CardContent>
        </Card>
        <LatestAnnouncements />
        <MasteryCard className="lg:col-span-2" />
        <MoocRecommendationsCard className="lg:col-span-3" />
      </div>
    </>
  );
}
