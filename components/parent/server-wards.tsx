"use client";

import { BookOpen, CalendarClock, CheckCircle2, ClipboardCheck, ClipboardList, PlayCircle, Send, TrendingUp, Video } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { StatusBadge } from "@/components/common/status-badge";
import { UserAvatar } from "@/components/common/user-avatar";
import { LinkButton } from "@/components/common/link-button";
import { GradePill } from "@/components/assessment/gradebook";
import { PageLoading } from "@/components/api/load-state";
import { ATTENDANCE_LABEL, ATTENDANCE_TONE, WORK_LABEL, WORK_TONE } from "@/components/parent/ward-views";
import { RELATIONSHIP_LABEL } from "@/lib/actions";
import { useServerWard, useServerWards, type Ward, type WardReport, type WardWorkRow } from "@/lib/api/parent-wards";
import { fmtAgo, fmtDate, fmtDay, fmtTime } from "@/lib/helpers";
import { useScope } from "@/lib/session";
import { loadState } from "@/lib/sources/load";

const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v)}%`);

function Figure({ label, value, extra, icon: Icon }: { label: string; value: React.ReactNode; extra?: React.ReactNode; icon: typeof TrendingUp }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </p>
      <p className="mt-1 flex items-center gap-2 text-xl font-semibold tabular-nums">{value}</p>
      {extra && <p className="text-xs text-muted-foreground">{extra}</p>}
    </div>
  );
}

function Figures({ r, schoolId }: { r: WardReport; schoolId: string }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Figure icon={TrendingUp} label="Learning progress" value={pct(r.progress)} extra={`${r.subjects.length} subjects`} />
      <Figure icon={ClipboardList} label="Average score" value={<>{pct(r.average)} {r.average != null && <GradePill percent={r.average} schoolId={schoolId} />}</>} extra={`${r.graded.length} graded`} />
      <Figure icon={Video} label="Live class attendance" value={pct(r.attendance_rate)} extra={`${r.attendance.filter((a) => a.status !== "absent").length} of ${r.attendance.length} classes`} />
      <Figure icon={CalendarClock} label="Work due" value={r.due.length} extra={r.overdue.length ? <span className="text-red-600 dark:text-red-400">{r.overdue.length} overdue or missed</span> : "Nothing overdue"} />
    </div>
  );
}

function WorkRow({ x }: { x: WardWorkRow }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5 text-sm">
      <StatusBadge tone={WORK_TONE[x.state]}>{WORK_LABEL[x.state]}</StatusBadge>
      <span className="min-w-0 flex-1 truncate">{x.title}</span>
      <span className="text-xs text-muted-foreground max-sm:basis-full sm:shrink-0">
        {x.subject_name} · {fmtDay(x.due_at)}
      </span>
    </div>
  );
}

function WardCard({ w }: { w: Ward }) {
  const r = w.report;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex min-w-0 items-center gap-3">
          <UserAvatar name={w.student.name} size="md" />
          <span className="min-w-0">
            <span className="block truncate" data-no-translate>
              {w.student.name}
            </span>
            <span className="block truncate text-xs font-normal text-muted-foreground">
              {r.class_name ?? "Not in a class"} · {w.school.name} · {RELATIONSHIP_LABEL[w.relationship]}
            </span>
          </span>
        </CardTitle>
        <CardAction>
          <LinkButton href={`/parent/children/${w.student.id}`} size="sm" variant="outline">
            Details
          </LinkButton>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          {r.session_label} · {r.last_active_at ? <>last active {fmtAgo(r.last_active_at)}</> : "hasn't signed in yet"}
        </p>
        <Figures r={r} schoolId={w.school.id} />
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <p className="mb-2 text-sm font-medium">Due next</p>
            {r.overdue.slice(0, 2).map((x) => (
              <WorkRow key={x.assessment_id} x={x} />
            ))}
            {r.due.slice(0, 3).map((x) => (
              <WorkRow key={x.assessment_id} x={x} />
            ))}
            {r.due.length + r.overdue.length === 0 && <p className="text-sm text-muted-foreground">Nothing due.</p>}
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Next live classes</p>
            {r.upcoming_live.slice(0, 3).map((l) => (
              <div key={l.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1 text-sm">
                <PlayCircle className="size-4 shrink-0 text-red-500" />
                <span className="min-w-0 flex-1 truncate">{l.title}</span>
                <span className="text-xs text-muted-foreground max-sm:basis-full max-sm:pl-6 sm:shrink-0">
                  {fmtDay(l.scheduled_at)} · {fmtTime(l.scheduled_at)}
                </span>
              </div>
            ))}
            {r.upcoming_live.length === 0 && <p className="text-sm text-muted-foreground">None scheduled.</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/** Linked children on the server (spec section 22.3). */
export function ServerWardList() {
  const { schoolId, sessionId } = useScope();
  const query = useServerWards(schoolId, sessionId);
  const wards = query.data;
  if (!wards) return <PageLoading state={loadState(true, query)} />;
  if (wards.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No children linked yet</CardTitle>
          <CardDescription>Your child&apos;s school links your account to them. Contact the school if a child is missing.</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      {wards.map((w) => (
        <WardCard key={w.link_id} w={w} />
      ))}
    </div>
  );
}

/** One child on the server (spec section 22.3). */
export function ServerWardPage({ id }: { id: string }) {
  const { schoolId, sessionId } = useScope();
  const query = useServerWard(schoolId, sessionId, id);
  const ward = query.data;
  if (!ward) {
    if (query.isError) {
      return <EmptyState title="Child not found" description="Only children your school has linked to your account appear here." action={<LinkButton href="/parent/children">My children</LinkButton>} className="mt-10" />;
    }
    return <PageLoading state={loadState(true, query)} />;
  }
  const r = ward.report;
  const activityIcon = { lesson: BookOpen, submission: Send, live: PlayCircle };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "My Children", href: "/parent/children" }, { label: ward.student.name }]}
        title={
          <span className="flex items-center gap-3">
            <UserAvatar name={ward.student.name} size="lg" className="shrink-0" />
            <span className="min-w-0">
              <span data-no-translate>{ward.student.name}</span>
              <span className="mt-1 block text-sm font-normal text-muted-foreground">
                {r.class_name ?? "Not in a class"} · {ward.school.name} · {r.session_label}
              </span>
            </span>
          </span>
        }
      />
      <div className="space-y-4">
        <Figures r={r} schoolId={ward.school.id} />
        <Tabs defaultValue="subjects">
          <TabsList variant="line" className="h-auto! w-full flex-wrap justify-start gap-y-1 sm:w-fit">
            <TabsTrigger value="subjects">Subjects ({r.subjects.length})</TabsTrigger>
            <TabsTrigger value="grades">Grades ({r.graded.length})</TabsTrigger>
            <TabsTrigger value="work">Work ({r.work.length})</TabsTrigger>
            <TabsTrigger value="live">Live classes ({r.attendance.length})</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>

          <TabsContent value="subjects">
            <Card>
              <CardContent className="divide-y">
                {r.subjects.length === 0 && <EmptyState title="Not registered for any subjects yet" className="border-0" />}
                {r.subjects.map((s) => (
                  <div key={s.course_id} className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-[1fr_200px] sm:items-center">
                    <div>
                      <p className="font-medium">{s.subject_name}</p>
                      <p className="text-xs text-muted-foreground">Teacher: {s.teacher_name ?? "—"}</p>
                    </div>
                    <div>
                      <p className="mb-1 flex justify-between text-xs text-muted-foreground">
                        <span>
                          {s.completed} of {s.total} items
                        </span>
                        <span className="tabular-nums">{Math.round(s.percent)}%</span>
                      </p>
                      <Progress value={s.percent} />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="grades">
            <Card>
              <CardContent>
                {r.graded.length === 0 ? (
                  <EmptyState icon={ClipboardCheck} title="No grades yet" description="Scores appear here once teachers have marked the work." className="border-0" />
                ) : (
                  <>
                    <ul className="divide-y sm:hidden">
                      {r.graded.map((g) => (
                        <li key={g.assessment_id} className="flex items-start gap-3 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">{g.title}</p>
                            <p className="text-xs text-muted-foreground">{g.subject_name}</p>
                            {g.feedback && <p className="mt-1 text-xs text-muted-foreground">“{g.feedback}”</p>}
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="text-sm font-medium tabular-nums">
                              {g.score}/{g.total_marks}
                            </span>
                            <GradePill percent={g.percent!} schoolId={ward.school.id} />
                          </div>
                        </li>
                      ))}
                    </ul>
                    <Table className="hidden sm:table">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Assessment</TableHead>
                          <TableHead>Subject</TableHead>
                          <TableHead className="text-right">Score</TableHead>
                          <TableHead>Grade</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {r.graded.map((g) => (
                          <TableRow key={g.assessment_id}>
                            <TableCell>
                              <p className="font-medium">{g.title}</p>
                              {g.feedback && <p className="text-xs text-muted-foreground">“{g.feedback}”</p>}
                            </TableCell>
                            <TableCell>{g.subject_name}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {g.score}/{g.total_marks}
                            </TableCell>
                            <TableCell>
                              <GradePill percent={g.percent!} schoolId={ward.school.id} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="work">
            <Card>
              <CardHeader>
                <CardTitle>Assignments, quizzes and tests</CardTitle>
                <CardDescription>Everything set this session, newest due date first.</CardDescription>
              </CardHeader>
              <CardContent className="divide-y">
                {r.work.length === 0 && <EmptyState title="No work set yet" className="border-0" />}
                {r.work.map((x) => (
                  <div key={x.assessment_id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                    <StatusBadge tone={WORK_TONE[x.state]}>{WORK_LABEL[x.state]}</StatusBadge>
                    <span className="min-w-0 flex-1 font-medium">{x.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {x.subject_name} · due {fmtDate(x.due_at)}
                      {x.submitted_at && ` · handed in ${fmtAgo(x.submitted_at)}`}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="live">
            <Card>
              <CardHeader>
                <CardTitle>Live class attendance</CardTitle>
                <CardDescription>Classes held this session. &quot;Left early&quot; means your child spent less than three quarters of the class in the room.</CardDescription>
              </CardHeader>
              <CardContent>
                {r.upcoming_live.length > 0 && (
                  <div className="mb-4 rounded-lg border bg-accent/40 p-3 text-sm">
                    <p className="mb-1 font-medium">Coming up</p>
                    {r.upcoming_live.slice(0, 3).map((l) => (
                      <p key={l.id} className="text-muted-foreground">
                        {fmtDay(l.scheduled_at)} {fmtTime(l.scheduled_at)} · {l.title}
                      </p>
                    ))}
                  </div>
                )}
                {r.attendance.length === 0 ? (
                  <EmptyState icon={PlayCircle} title="No live classes held yet" className="border-0" />
                ) : (
                  <>
                    <ul className="divide-y sm:hidden">
                      {r.attendance.map((a) => (
                        <li key={a.live_id} className="flex items-start gap-3 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">{a.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {a.subject_name} · {fmtDate(a.scheduled_at)}
                              {a.status !== "absent" && ` · ${Math.round(a.minutes)} min`}
                            </p>
                          </div>
                          <StatusBadge tone={ATTENDANCE_TONE[a.status]} className="shrink-0">
                            {ATTENDANCE_LABEL[a.status]}
                          </StatusBadge>
                        </li>
                      ))}
                    </ul>
                    <Table className="hidden sm:table">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Class</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead>Attendance</TableHead>
                          <TableHead className="text-right">Minutes</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {r.attendance.map((a) => (
                          <TableRow key={a.live_id}>
                            <TableCell>
                              <p className="font-medium">{a.title}</p>
                              <p className="text-xs text-muted-foreground">{a.subject_name}</p>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">{fmtDate(a.scheduled_at)}</TableCell>
                            <TableCell>
                              <StatusBadge tone={ATTENDANCE_TONE[a.status]}>{ATTENDANCE_LABEL[a.status]}</StatusBadge>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{a.status === "absent" ? "—" : Math.round(a.minutes)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="activity">
            <Card>
              <CardHeader>
                <CardTitle>Recent activity</CardTitle>
                <CardDescription>Lessons completed, work handed in and live classes joined.</CardDescription>
              </CardHeader>
              <CardContent>
                {r.activity.length === 0 && <EmptyState icon={CheckCircle2} title="No activity yet this session" className="border-0" />}
                <ol className="space-y-3">
                  {r.activity.map((a, i) => {
                    const Icon = activityIcon[a.kind];
                    return (
                      <li key={i} className="flex items-start gap-3 text-sm">
                        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1">
                          <span className="font-medium">{a.title}</span>
                          <span className="block text-xs text-muted-foreground">
                            {a.kind === "lesson" ? "Completed" : a.kind === "submission" ? "Handed in" : "Joined live class"} · {a.subject_name} · {fmtAgo(a.at)}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
