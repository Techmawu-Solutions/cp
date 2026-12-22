"use client";

import { NamedStudent } from "@/components/common/student-name";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Circle, MessageSquare, UserCheck, UserX, Users, UserSquare2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Cover } from "@/components/academic/thumbnail";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { AppSelect } from "@/components/common/app-select";
import { EmptyState } from "@/components/common/empty-state";
import { UrlTabs } from "@/components/common/url-tabs";
import { DataTable } from "@/components/tables/data-table";
import { UsageChart } from "@/components/dashboard/charts";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/api/load-state";
import { ApiAttendanceRegister } from "@/components/classroom/api-attendance-register";
import { GradePill, PerformanceBars } from "@/components/assessment/gradebook";
import { LiveBadge } from "@/components/classroom/live-badge";
import { StatusBadge } from "@/components/common/status-badge";
import { ApiError, api, unwrap } from "@/lib/api/client";
import { useApiClasses } from "@/lib/api/academic";
import { useApiTeaching } from "@/lib/api/dashboards";
import { gradeAssessment, gradeSubmission, useApiGradebook } from "@/lib/api/gradebook";
import { useApiLearnCourses } from "@/lib/api/learn";
import { useLiveClasses } from "@/lib/api/live";
import {
  registerSubjects,
  unregisterSubjects,
  useEnrolmentBoard,
  useLiveAttendanceList,
  useAttendanceSummary,
  usePlatformAttendance,
  usePlatformLive,
  usePlatformRecordings,
  usePlatformStudentReports,
  usePlatformTeacherReports,
  useSetupGuide,
  useStudentClass,
  useTeachingStudents,
  useRefreshSchool,
} from "@/lib/api/remaining";
import { useApiSchools } from "@/lib/api/schools";
import { scope } from "@/lib/api/workspace";
import { loadState } from "@/lib/sources/load";
import { studentPerformance } from "@/lib/queries";
import { useCurrentUser, useScope } from "@/lib/session";
import { fmtAgo, fmtDateTime, fmtDuration } from "@/lib/helpers";
import { cn } from "@/lib/utils";
import type { ReportPeriod } from "@/lib/api/recordings";

const nameOf = (s: { first_name: string; middle_name?: string | null; last_name: string }) => [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(" ");
const refused = (e: unknown, fallback: string) => {
  const why = e instanceof ApiError ? (e.details[0]?.messages?.[0] ?? e.message) : undefined;
  toast.error(why || fallback);
};

export function ServerSetupPage() {
  const { schoolId, sessionId, school, session } = useScope();
  const query = useSetupGuide(schoolId, sessionId);
  const state = loadState(!!sessionId, query);
  const g = query.data;
  if (state.pending || state.error || !g) return <PageLoading state={state} />;
  const steps = [
    { title: "Create academic year", done: g.years > 0, detail: `${g.years} academic years`, href: "/school/academic-sessions" },
    { title: "Create academic session", done: !!g.session, detail: g.session ? `Active: ${g.session.label}` : "No active session", href: "/school/academic-sessions" },
    { title: "Create programmes", done: g.programmes > 0, detail: `${g.programmes} programmes`, href: "/school/programmes" },
    { title: "Create classes", done: g.classes > 0, detail: `${g.classes} classes`, href: "/school/classes" },
    { title: "Create subjects", done: g.subjects > 0, detail: `${g.subjects} subjects`, href: "/school/subjects" },
    { title: "Create teachers", done: g.teachers > 0, detail: `${g.teachers} teachers`, href: "/school/teachers" },
    { title: "Import students", done: g.students > 0, detail: `${g.students} students`, href: "/school/students/import" },
    { title: "Assign students to classes", done: g.students > 0 && g.placed === g.students, detail: `${g.placed} of ${g.students} placed`, href: "/school/students" },
    { title: "Assign teachers to subjects", done: g.teaching > 0, detail: `${g.teaching} class-subject assignments`, href: "/school/subjects" },
    { title: "Register students for subjects", done: g.enrollments > 0, detail: `${g.enrollments} registrations`, href: "/school/enrolments" },
    { title: "Begin teaching", done: g.teaching_started, detail: `${g.courses} courses ready for teachers`, href: "/school/courses" },
  ];
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  return (
    <>
      <PageHeader title="Setup Guide" description={`Get ${school?.shortName ?? "your school"} ready for ${session.label}. Steps complete automatically as you work.`} />
      <Card className="mb-4">
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex-1">
            <p className="font-medium">
              {done} of {steps.length} steps complete
            </p>
            <Progress value={(done / steps.length) * 100} className="mt-2" />
          </div>
          {next && (
            <LinkButton href={next.href}>
              Next: {next.title} <ArrowRight />
            </LinkButton>
          )}
        </CardContent>
      </Card>
      <ol className="relative space-y-2">
        {steps.map((s, i) => (
          <li key={s.title}>
            <Link href={s.href} className={cn("flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:border-primary/40", s === next && "border-primary ring-2 ring-primary/15")}>
              {s.done ? <CheckCircle2 className="size-6 shrink-0 text-emerald-600" /> : <Circle className="size-6 shrink-0 text-muted-foreground" />}
              <span className="w-6 text-sm text-muted-foreground tabular-nums">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className={cn("font-medium", s.done && "text-muted-foreground")}>{s.title}</p>
                <p className="text-xs text-muted-foreground">{s.detail}</p>
              </div>
              <ArrowRight className="size-4 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}

export function ServerEnrolmentsPage() {
  return (
    <RequirePermission perm="subjects.assign">
      <ServerEnrolments />
    </RequirePermission>
  );
}

function ServerEnrolments() {
  const { schoolId, sessionId, session } = useScope();
  const editable = useSessionEditable();
  const refresh = useRefreshSchool();
  const classes = useApiClasses(schoolId, sessionId);
  const [classId, setClassId] = useState("");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const rows = classes.data ?? [];
  const active = rows.find((c) => c.id === classId) ?? rows[0];
  const board = useEnrolmentBoard(schoolId, sessionId, active?.id ?? null);
  const state = loadState(!!sessionId, classes, board);
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!active) return <EmptyState title="No classes in this session" description="Create classes before registering students for subjects." />;
  const data = board.data;
  if (!data) return <PageLoading state={state} />;
  const roster = data.students;
  const subjects = data.subjects;
  const isOn = (sid: string, sub: string) => roster.find((s) => s.id === sid)?.subject_ids.includes(sub) ?? false;
  const colCount = (sub: string) => roster.filter((s) => s.subject_ids.includes(sub)).length;
  const visible = roster.filter((s) => `${s.first_name} ${s.last_name} ${s.student_number}`.toLowerCase().includes(q.toLowerCase()));
  const targets = picked.size ? [...picked] : roster.map((s) => s.id);

  const change = async (on: boolean, studentIds: string[], subjectIds: string[], subjectName?: string) => {
    try {
      const n = on ? await registerSubjects(schoolId!, sessionId!, active.id, studentIds, subjectIds) : await unregisterSubjects(schoolId!, sessionId!, active.id, studentIds, subjectIds);
      await refresh();
      toast.success(subjectName ? (on ? `${subjectName}: ${n} registrations added` : `${subjectName}: ${n} registrations removed`) : on ? `${n} registrations added` : `${n} registrations removed`);
    } catch (e) {
      refused(e, "The registrations couldn't be changed.");
    }
  };

  return (
    <>
      <PageHeader title="Subject Enrolment" description={`Register ${active.name} students for subjects in ${session.label}.`} breadcrumbs={[{ label: "Students", href: "/school/students" }, { label: "Enrolments" }]} />
      <SessionBanner />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <AppSelect className="sm:w-56" value={active.id} onChange={(v) => (setClassId(v), setPicked(new Set()))} options={rows.map((c) => ({ value: c.id, label: `${c.name} — ${c.programme.name}` }))} />
        <Input className="sm:max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search students" />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[280px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>{active.name}</CardTitle>
            <CardDescription>Register the {picked.size ? `${picked.size} selected students` : "entire class"} in one step.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {subjects.length === 0 && <p className="text-sm text-muted-foreground">No subjects assigned to this class yet — add them from the class page.</p>}
            {subjects.map((s) => {
              const n = colCount(s.id);
              const all = roster.length > 0 && n === roster.length;
              return (
                <label key={s.id} className="flex items-center gap-2.5 rounded-md px-1 py-1 text-sm">
                  <Checkbox
                    checked={all}
                    indeterminate={n > 0 && !all}
                    disabled={!editable}
                    onCheckedChange={(c) => void change(!!c, targets, [s.id], s.name)}
                  />
                  <span className="size-2 rounded-full" style={{ background: s.color }} />
                  <span className="flex-1">{s.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {n}/{roster.length}
                  </span>
                </label>
              );
            })}
            {editable && subjects.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t pt-3">
                <Button size="sm" onClick={() => void change(true, targets, subjects.map((s) => s.id))}>
                  <UserCheck /> Register all subjects
                </Button>
                <Button size="sm" variant="outline" onClick={() => void change(false, targets, subjects.map((s) => s.id))}>
                  <UserX /> Remove all
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="gap-0 overflow-hidden p-0">
          {roster.length === 0 ? (
            <EmptyState title="No students in this class" className="m-4" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="sticky left-0 z-10 w-10 bg-muted/40 px-3 py-2">
                      <Checkbox checked={picked.size === roster.length} indeterminate={picked.size > 0 && picked.size < roster.length} onCheckedChange={(c) => setPicked(c ? new Set(roster.map((s) => s.id)) : new Set())} aria-label="Select all" />
                    </th>
                    <th className="sticky left-10 z-10 min-w-44 bg-muted/40 px-3 py-2 text-left text-xs font-medium text-muted-foreground uppercase">Student</th>
                    {subjects.map((s) => (
                      <th key={s.id} className="px-2 py-2 text-center text-xs font-medium whitespace-nowrap" title={s.name}>
                        {s.code}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((st) => (
                    <tr key={st.id} className={cn("border-t", picked.has(st.id) && "bg-accent/40")}>
                      <td className="sticky left-0 bg-card px-3 py-1.5">
                        <Checkbox
                          checked={picked.has(st.id)}
                          onCheckedChange={(c) =>
                            setPicked((p) => {
                              const n = new Set(p);
                              if (c) n.add(st.id);
                              else n.delete(st.id);
                              return n;
                            })
                          }
                          aria-label={`Select ${nameOf(st)}`}
                        />
                      </td>
                      <td className="sticky left-10 bg-card px-3 py-1.5">
                        <NamedStudent name={nameOf(st)} username={st.school_username ?? st.username} nameClassName="whitespace-nowrap" />
                        <p className="text-xs text-muted-foreground">{st.student_number}</p>
                      </td>
                      {subjects.map((s) => (
                        <td key={s.id} className="px-2 py-1.5 text-center">
                          <Checkbox checked={isOn(st.id, s.id)} disabled={!editable} onCheckedChange={(c) => void change(!!c, [st.id], [s.id])} aria-label={`${nameOf(st)} — ${s.name}`} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}

export function ServerAttendancePage() {
  const { schoolId, sessionId, session } = useScope();
  const editable = useSessionEditable();
  const classes = useApiClasses(schoolId, sessionId);
  const summary = useAttendanceSummary(schoolId, sessionId);
  const live = useLiveAttendanceList(schoolId, sessionId);
  const state = loadState(!!sessionId, classes);
  if (state.pending || state.error) return <PageLoading state={state} />;
  const classRows = (classes.data ?? []).map((c) => ({ id: c.id, name: c.name }));
  return (
    <RequirePermission perm="students.view">
      <PageHeader title="Attendance" description={`School registers and live-class attendance for ${session.label}.`} />
      <SessionBanner />
      <Suspense>
        <UrlTabs tabs={[{ value: "register", label: "Class register" }, { value: "summary", label: "Summary" }, { value: "live", label: "Live classes" }]}>
          {(tab) =>
            tab === "register" ? (
              <ApiAttendanceRegister classes={classRows} editable={editable} />
            ) : tab === "summary" ? (
              <Card>
                <CardHeader>
                  <CardTitle>Attendance rate by class</CardTitle>
                  <CardDescription>Present or late, as a share of all records this session</CardDescription>
                </CardHeader>
                <CardContent>
                  {summary.isPending ? <PageLoading state={loadState(true, summary)} /> : <UsageChart data={(summary.data ?? []).map((c) => ({ label: c.name, physical: c.physical, live: c.live }))} series={[{ key: "physical", label: "School days" }, { key: "live", label: "Live classes" }]} percent height={300} />}
                </CardContent>
              </Card>
            ) : live.isPending ? (
              <PageLoading state={loadState(true, live)} />
            ) : (
              <DataTable
                rows={live.data ?? []}
                search={(r) => `${r.student.name} ${r.student.student_number} ${r.live?.title ?? ""} ${r.class}`}
                emptyTitle="No live-class attendance yet"
                columns={[
                  { key: "student", header: "Student", cell: (r) => <NamedStudent name={r.student.name} /> },
                  { key: "class", header: "Class", cell: (r) => r.class },
                  { key: "live", header: "Live class", cell: (r) => r.live?.title ?? "—" },
                  { key: "date", header: "Date", cell: (r) => r.date },
                  { key: "join", header: "Joined", cell: (r) => (r.join_time ? fmtDateTime(r.join_time) : "—") },
                  { key: "mins", header: "Minutes", cell: (r) => r.minutes },
                  { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
                ]}
              />
            )
          }
        </UrlTabs>
      </Suspense>
    </RequirePermission>
  );
}

export function ServerTeacherClassesPage() {
  const { schoolId, sessionId, session } = useScope();
  const editable = useSessionEditable();
  const teaching = useApiTeaching(schoolId, sessionId);
  const live = useLiveClasses();
  const state = loadState(!!sessionId, teaching);
  if (state.pending || state.error || !teaching.data) return <PageLoading state={state} />;
  const t = teaching.data;
  const byCourse = new Set(live.rows.filter((l) => l.status === "live").map((l) => l.course.id));
  const classIds = [...new Set(t.courses.map((c) => c.class.id))];
  const form = t.form_classes;
  return (
    <>
      <PageHeader title="My Classes" description={`Classes you teach in ${session.label}${form.length ? ` · class teacher of ${form.map((c) => c.name).join(", ")}` : ""}.`} />
      <SessionBanner />
      <Suspense>
        <UrlTabs tabs={[{ value: "classes", label: "Classes" }, ...(form.length ? [{ value: "register", label: "Class register" }] : [])]}>
          {(tab) =>
            tab === "register" ? (
              <ApiAttendanceRegister classes={form} editable={editable} />
            ) : classIds.length === 0 ? (
              <EmptyState title="No classes assigned" />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {classIds.map((cid) => {
                  const mine = t.courses.filter((c) => c.class.id === cid);
                  const cls = mine[0]!.class;
                  const formClass = form.find((c) => c.id === cid);
                  return (
                    <Card key={cid} className={cn({ "overflow-hidden pt-0": !!cls.thumbnail_url })}>
                      {cls.thumbnail_url && <Cover url={cls.thumbnail_url} name={cls.name} className="aspect-auto h-28" />}
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          {cls.name} {formClass && <Badge variant="secondary">Form class</Badge>}
                        </CardTitle>
                        <CardDescription>
                          {formClass?.programme ?? ""} {formClass ? "·" : ""} {formClass?.students ?? mine.reduce((n, c) => Math.max(n, c.students), 0)} students
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-1.5">
                        {mine.map((c) => (
                          <Link key={c.id} href={`/teacher/courses/${c.id}`} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm hover:bg-muted">
                            <span className="flex items-center gap-2">
                              <span className="size-2 rounded-full" style={{ background: c.subject.color }} />
                              {c.subject.name}
                            </span>
                            <span className="flex items-center gap-2 text-xs text-muted-foreground">
                              {byCourse.has(c.id) && <LiveBadge />}
                              {c.students} students
                            </span>
                          </Link>
                        ))}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )
          }
        </UrlTabs>
      </Suspense>
    </>
  );
}

function CoursePerformance({ courseId, studentId, title }: { courseId: string; studentId: string; title: string }) {
  const { schoolId, sessionId } = useScope();
  const book = useApiGradebook(schoolId, sessionId, courseId);
  if (!book.data || !schoolId || !sessionId) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const assessments = book.data.assessments.map((a) => gradeAssessment(schoolId, sessionId, courseId, a));
  const submissions = book.data.scores.map(gradeSubmission);
  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 font-medium">{title}</p>
      <PerformanceBars perf={studentPerformance(studentId, assessments, submissions)} />
    </div>
  );
}

export function ServerTeacherStudentsPage() {
  const { schoolId, sessionId } = useScope();
  const me = useCurrentUser();
  const router = useRouter();
  const query = useTeachingStudents(schoolId, sessionId);
  const state = loadState(!!sessionId, query);
  const [open, setOpen] = useState<TeachingStudent | null>(null);
  if (state.pending || state.error || !query.data) return <PageLoading state={state} />;
  const { students, courses } = query.data;
  const courseOf = (id: string) => courses.find((c) => c.id === id);
  return (
    <>
      <PageHeader title="Students" description="Everyone you teach this session." />
      <SessionBanner />
      <DataTable
        rows={students}
        search={(s) => `${s.first_name} ${s.last_name} ${s.student_number}`}
        onRowClick={setOpen}
        initialSort={{ key: "name", dir: "asc" }}
        filters={[{ key: "class", label: "Classes", options: [...new Map(students.filter((s) => s.class).map((s) => [s.class!.id, s.class!.name])).entries()].map(([value, label]) => ({ value, label })), predicate: (s, v) => s.class?.id === v }]}
        columns={[
          { key: "name", header: "Student", sort: (s) => `${s.last_name} ${s.first_name}`, cell: (s) => <NamedStudent name={nameOf(s)} username={s.school_username ?? s.username} /> },
          { key: "class", header: "Class", cell: (s) => s.class?.name },
          { key: "subjects", header: "My subjects", cell: (s) => s.course_ids.map((id) => courseOf(id)?.subject.code).filter(Boolean).join(", ") },
          { key: "score", header: "Average", sort: (s) => s.average ?? -1, cell: (s) => (s.average == null ? "—" : <span className="flex items-center gap-2 tabular-nums">{s.average.toFixed(0)}% <GradePill percent={s.average} /></span>) },
          { key: "active", header: "Last active", cell: (s) => <span className="text-xs text-muted-foreground">{s.last_active_at ? fmtAgo(s.last_active_at) : "Never"}</span> },
        ]}
      />
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Student Performance</DialogTitle>
            <DialogDescription>
              {open ? nameOf(open) : ""}
              {open && <span className="font-mono text-xs"> ({open.school_username ?? open.username})</span>} · {open?.class?.name}
            </DialogDescription>
          </DialogHeader>
          {open?.course_ids.map((id) => (
            <CoursePerformance key={id} courseId={id} studentId={open.id} title={courseOf(id)?.subject.name ?? ""} />
          ))}
          {open && me && (
            <Button
              variant="outline"
              onClick={() => {
                void unwrap(api.POST("/v1/chat/conversations", { body: { user_id: open.user_id }, headers: schoolId ? scope(schoolId) : undefined }))
                  .then(({ data }) => router.push(`/messages?c=${data.id}`))
                  .catch((e) => refused(e, "That chat couldn't be opened."));
              }}
            >
              <MessageSquare /> Message {open.first_name}
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

type TeachingStudent = NonNullable<ReturnType<typeof useTeachingStudents>["data"]>["students"][number];

export function ServerStudentClassesPage() {
  const { schoolId, sessionId, session } = useScope();
  const mine = useStudentClass(schoolId, sessionId);
  const courses = useApiLearnCourses(schoolId, sessionId);
  const live = useLiveClasses();
  const state = loadState(!!sessionId, mine, courses);
  if (state.pending || state.error) return <PageLoading state={state} />;
  const cls = mine.data?.class;
  if (!cls)
    return (
      <>
        <PageHeader title="My Classes" />
        <SessionBanner />
        <EmptyState title="You're not in a class this session" description="Your school administrator places you in a class." />
      </>
    );
  const byCourse = new Set(live.rows.filter((l) => l.status === "live").map((l) => l.course.id));
  return (
    <>
      <PageHeader title="My Classes" description={session.label} />
      <SessionBanner />
      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="text-xl">{cls.name}</CardTitle>
          <CardDescription>{cls.programme}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-6 text-sm">
          <span className="flex items-center gap-2">
            <UserSquare2 className="size-4 text-muted-foreground" /> Class teacher: {cls.class_teacher ?? "Unassigned"}
          </span>
          <span className="flex items-center gap-2">
            <Users className="size-4 text-muted-foreground" /> {cls.students} students
          </span>
        </CardContent>
      </Card>
      <h2 className="mb-2 font-semibold">Subjects in {cls.name}</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {(courses.data ?? []).map((c) => (
          <Link key={c.id} href={`/learn/${c.id}`}>
            <Card className={cn("h-full hover:shadow-md hover:ring-primary/30", byCourse.has(c.id) && "ring-2 ring-red-500/60")}>
              <CardContent className="flex items-center gap-3">
                <span className="h-10 w-1.5 rounded-full" style={{ background: c.subject.color }} />
                <div className="min-w-0">
                  <p className="font-medium">
                    {c.subject.name} — {cls.name}
                  </p>
                  <p className="text-sm text-muted-foreground">{c.teacher.name}</p>
                </div>
                {byCourse.has(c.id) && <LiveBadge className="ml-auto" />}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}

export function ServerPlatformLivePage() {
  return (
    <RequirePermission perm="live_classes.view">
      <PageHeader title="Live Classroom" description="Live sessions, recordings and attendance across all schools." breadcrumbs={[{ label: "Live Classroom" }]} />
      <Suspense>
        <PlatformLiveBody />
      </Suspense>
    </RequirePermission>
  );
}

function PlatformLiveBody() {
  const schools = useApiSchools();
  const [schoolId, setSchoolId] = useState("");
  const [period, setPeriod] = useState<ReportPeriod>("term");
  const live = usePlatformLive(schoolId ? { school_id: schoolId } : {});
  const recordings = usePlatformRecordings(schoolId ? { school_id: schoolId } : {});
  const attendance = usePlatformAttendance(schoolId ? { school_id: schoolId } : {});
  const teachers = usePlatformTeacherReports(period);
  const students = usePlatformStudentReports(period);
  const schoolFilter = (
    <AppSelect className="mb-4 sm:w-56" value={schoolId || "__all"} onChange={(v) => setSchoolId(v === "__all" ? "" : v)} options={[{ value: "__all", label: "All schools" }, ...(schools.data ?? []).map((s) => ({ value: s.id, label: s.name }))]} />
  );
  return (
    <UrlTabs tabs={[{ value: "sessions", label: "Live Sessions" }, { value: "recordings", label: "Recordings" }, { value: "attendance", label: "Attendance" }, { value: "reports", label: "Reports" }]}>
      {(tab) =>
        tab === "sessions" ? (
          <>
            {schoolFilter}
            {live.isPending ? (
              <PageLoading state={loadState(true, live)} />
            ) : (
              <DataTable
                rows={live.data?.data ?? []}
                search={(r) => `${r.title} ${r.school.name} ${r.class} ${r.teacher}`}
                emptyTitle="No live classes"
                columns={[
                  { key: "when", header: "When", sort: (r) => r.scheduled_at, cell: (r) => fmtDateTime(r.scheduled_at) },
                  { key: "title", header: "Class", cell: (r) => <span data-no-translate>{r.title}</span> },
                  { key: "school", header: "School", cell: (r) => r.school.short_name },
                  { key: "class", header: "Class", cell: (r) => `${r.subject} — ${r.class}` },
                  { key: "teacher", header: "Teacher", cell: (r) => r.teacher },
                  { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
                  { key: "open", header: "", cell: (r) => <LinkButton href={`/classroom/${r.id}/lobby`} variant="outline" size="sm">Open</LinkButton> },
                ]}
              />
            )}
          </>
        ) : tab === "recordings" ? (
          <>
            {schoolFilter}
            {recordings.isPending ? (
              <PageLoading state={loadState(true, recordings)} />
            ) : (recordings.data?.data.length ?? 0) === 0 ? (
              <EmptyState title="No recordings yet" />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(recordings.data?.data ?? []).map((r) => (
                  <Link key={r.id} href={`/recordings/${r.id}`} className="rounded-xl border bg-card p-4 hover:border-primary/40">
                    <p className="font-medium" data-no-translate>
                      {r.title}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {r.school.short_name} · {r.class} · {fmtDuration(r.duration_seconds)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </>
        ) : tab === "attendance" ? (
          <>
            {schoolFilter}
            {attendance.isPending ? (
              <PageLoading state={loadState(true, attendance)} />
            ) : (
              <DataTable
                rows={attendance.data?.data ?? []}
                search={(r) => `${r.student.name} ${r.school.name} ${r.live?.title ?? ""}`}
                emptyTitle="No live-class attendance yet"
                columns={[
                  { key: "student", header: "Student", cell: (r) => r.student.name },
                  { key: "school", header: "School", cell: (r) => r.school.short_name },
                  { key: "class", header: "Class", cell: (r) => r.class },
                  { key: "live", header: "Live class", cell: (r) => r.live?.title ?? "—" },
                  { key: "date", header: "Date", cell: (r) => r.date },
                  { key: "mins", header: "Minutes", cell: (r) => r.minutes },
                  { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
                ]}
              />
            )}
          </>
        ) : (
          <div className="space-y-4">
            <AppSelect className="sm:w-48" value={period} onChange={(v) => setPeriod(v as ReportPeriod)} options={[{ value: "week", label: "This week" }, { value: "month", label: "This month" }, { value: "term", label: "This term" }, { value: "year", label: "Academic year" }]} />
            {teachers.isPending || students.isPending ? (
              <PageLoading state={loadState(true, teachers, students)} />
            ) : (
              <>
                <DataTable
                  rows={(teachers.data?.data ?? []).map((r) => ({ ...r, id: r.teacher.id }))}
                  search={(r) => `${r.teacher.name} ${r.school}`}
                  emptyTitle="No classes were due in this period"
                  columns={[
                    { key: "teacher", header: "Teacher", cell: (r) => r.teacher.name },
                    { key: "school", header: "School", cell: (r) => r.school },
                    { key: "held", header: "Held", cell: (r) => `${r.held} / ${r.due}` },
                    { key: "delivery", header: "Delivered", cell: (r) => (r.delivery_rate == null ? "—" : `${Math.round(r.delivery_rate)}%`) },
                    { key: "att", header: "Student attendance", cell: (r) => (r.attendance_rate == null ? "—" : `${Math.round(r.attendance_rate)}%`) },
                  ]}
                />
                <DataTable
                  rows={(students.data?.data ?? []).map((r) => ({ ...r, id: r.student.id }))}
                  search={(r) => `${r.student.name} ${r.school}`}
                  emptyTitle="No attendance in this period"
                  columns={[
                    { key: "student", header: "Student", cell: (r) => r.student.name },
                    { key: "school", header: "School", cell: (r) => r.school },
                    { key: "att", header: "Attended", cell: (r) => `${r.attended} / ${r.expected}` },
                    { key: "rate", header: "Attendance", cell: (r) => (r.attendance_rate == null ? "—" : `${Math.round(r.attendance_rate)}%`) },
                    { key: "mins", header: "Minutes", cell: (r) => r.minutes },
                  ]}
                />
              </>
            )}
          </div>
        )
      }
    </UrlTabs>
  );
}
