"use client";

import { SignInNames } from "@/components/common/sign-in-names";
import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowRightLeft, History, KeyRound, Pencil, Phone, RotateCcw, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { StatusBadge } from "@/components/common/status-badge";
import { UserAvatar } from "@/components/common/user-avatar";
import { StudentForm } from "@/components/forms/people-forms";
import { RequirePermission } from "@/components/layout/app-shell";
import { useSchoolData, studentPerformance, gradeLetter, classWindow, type ClassWindow } from "@/lib/queries";
import { studentName, teacherName, useCurrentUser } from "@/lib/session";
import { useStore } from "@/lib/store";
import { fmtAgo, fmtDate, fmtDateTime } from "@/lib/helpers";
import { isLive } from "@/lib/publishing";
import { StudentLiveSummary } from "@/components/classroom/live-reports";
import { studentRules, takenIndexNumbers } from "@/lib/students";
import { SignInSlipsDialog } from "@/components/school/sign-in-slips";
import { GuardianCard } from "@/components/school/guardian-card";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { reinstateStudent } from "@/lib/actions";
import { sessionLabel } from "@/lib/session";
import { useSessionEditable } from "@/components/academic/session-banner";
import { ChangeClassDialog, TransferInCard, TransferOutCard, TransferOutDialog } from "@/components/school/student-moves";
import type { Course } from "@/lib/types";

export default function StudentDetailPage() {
  return (
    <RequirePermission perm="students.view">
      <StudentDetail />
    </RequirePermission>
  );
}

function StudentDetail() {
  const { id } = useParams<{ id: string }>();
  const d = useSchoolData();
  const allStudents = useStore((s) => s.students);
  const schools = useStore((s) => s.schools);
  const me = useCurrentUser();
  const router = useRouter();
  const db = useStore();
  const [editOpen, setEditOpen] = useState(false);
  const [reinstating, setReinstating] = useState(false);
  const [slipOpen, setSlipOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const editable = useSessionEditable();
  const student = d.byId.student.get(id);
  const user = db.users.find((u) => u.id === student?.userId);
  // One row per session: the class the student was in, so 2A1 last year and 3A1 this year both show (spec section 22.4).
  const history = useMemo(
    () =>
      db.placements
        .filter((p) => p.studentId === id)
        .map((p) => {
          const className = (classId: string) => db.classes.find((c) => c.id === classId)?.name ?? "?";
          // Moves within the session read as "2A1, then 2A2 from 12 Nov 2026" (spec section 22.5).
          const moves = db.classMoves.filter((m) => m.studentId === id && m.sessionId === p.sessionId).sort((a, b) => a.movedOn.localeCompare(b.movedOn));
          const value = moves.length ? [className(moves[0]!.fromClassId), ...moves.map((m) => `then ${className(m.toClassId)} from ${fmtDate(m.movedOn)}`)].join(", ") : className(p.classId);
          return { p, session: db.academicSessions.find((x) => x.id === p.sessionId), value };
        })
        .sort((a, b) => (b.session?.startDate ?? "").localeCompare(a.session?.startDate ?? "")),
    [db.placements, db.academicSessions, db.classes, db.classMoves, id],
  );

  const courses = useMemo(() => {
    if (!student) return [];
    const courseOf = (e: { classId: string; subjectId: string }) => d.courses.find((c) => c.classId === e.classId && c.subjectId === e.subjectId);
    // A class the student moved out of this session shows too, with only the work from their time there (spec section 22.5).
    const rows: { course: Course; window?: ClassWindow }[] = [
      ...d.enrollments.filter((e) => e.studentId === student.id).flatMap((e) => {
        const course = courseOf(e);
        return course ? [{ course, window: classWindow(course, student.id, d) }] : [];
      }),
      ...d.pastEnrollments.filter((e) => e.studentId === student.id).flatMap((e) => {
        const course = courseOf(e);
        return course ? [{ course, window: { from: e.from, until: e.until } }] : [];
      }),
    ];
    return rows.map(({ course, window }) => {
      const assessments = d.assessments.filter((a) => a.courseId === course.id);
      const perf = studentPerformance(student.id, assessments, d.submissions, window);
      const items = d.contents.filter((c) => c.courseId === course.id && isLive(c));
      const done = db.progress.filter((p) => p.studentId === student.id && items.some((i) => i.id === p.contentId)).length;
      return { course, window, perf, progress: items.length ? (done / items.length) * 100 : 0 };
    });
  }, [student, d, db.progress]);

  if (!student || !d.school) return <EmptyState title="Student not found" description="Students are only visible within their own school." action={<Button onClick={() => router.push("/school/students")}>Back to students</Button>} />;
  const cls = d.byId.class.get(d.classOf.get(student.id) ?? "");
  const rules = studentRules(d.school, cls?.level);
  const attendance = d.attendance.filter((a) => a.studentId === student.id);
  const phys = attendance.filter((a) => a.kind === "physical");
  const live = attendance.filter((a) => a.kind === "live");
  const rate = (xs: typeof attendance) => (xs.length ? (xs.filter((a) => a.status === "present" || a.status === "late").length / xs.length) * 100 : 0);
  const overall = courses.filter((c) => c.perf.overall != null);
  const avgOverall = overall.length ? overall.reduce((a, c) => a + c.perf.overall!, 0) / overall.length : null;
  const subs = d.submissions.filter((s) => s.studentId === student.id).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Students", href: "/school/students" }, { label: studentName(student) }]}
        title={
          <span className="flex items-center gap-3">
            <UserAvatar name={studentName(student)} color={user?.avatarColor} size="lg" />
            <span>
              {studentName(student)}
              <span className="mt-1 flex flex-wrap items-center gap-2 text-sm font-normal text-muted-foreground">
                <code>{student.studentNumber}</code>{student.schoolUsername && <code>· {student.schoolUsername}</code>} · {cls?.name ?? "Not in a class"} · <StatusBadge status={student.status} />
              </span>
            </span>
          </span>
        }
        actions={
          <>
            {/* A reset link needs an email; without one, a new sign-in slip does the same job (spec section 10.1). */}
            {me?.can("students.update") && editable && student.status === "active" && cls && (
              <Button variant="outline" onClick={() => setChanging(true)}>
                <ArrowRightLeft /> Change class
              </Button>
            )}
            {me?.can("students.transfer") && student.status === "active" && (
              <Button variant="outline" onClick={() => setTransferring(true)}>
                <ArrowRightLeft /> Transfer out
              </Button>
            )}
            {me?.can("users.update") && student.status === "active" && !user?.email && (
              <Button variant="outline" onClick={() => setSlipOpen(true)}>
                <KeyRound /> Sign-in slip
              </Button>
            )}
            {me?.can("users.update") && user?.email && student.status !== "transferred" && (
              <Button variant="outline" onClick={() => (useStore.getState().setPassword(student.userId, "password"), toast.success("Password reset link sent", { description: `Prototype: password set to "password"` }))}>
                <KeyRound /> Reset password
              </Button>
            )}
            {me?.can("students.update") && student.status !== "transferred" && (
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil /> Edit
              </Button>
            )}
            {me?.can("students.promote") && student.status !== "active" && student.status !== "transferred" && (
              <Button variant="outline" onClick={() => setReinstating(true)}>
                <RotateCcw /> Reinstate
              </Button>
            )}
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Row label="Student ID" value={student.studentNumber} />
              {rules.indexNumber && <Row label="Index number" value={student.indexNumber ?? "Not recorded"} />}
              {rules.jhsIndex !== "none" && <Row label="JHS index number" value={student.jhsIndexNumber ?? "Not recorded"} />}
              <Row label="Admission year" value={student.admissionYear ? String(student.admissionYear) : "—"} />
              <Row label="Gender" value={student.gender === "M" ? "Male" : "Female"} />
              <Row label="Date of birth" value={student.dateOfBirth ? fmtDate(student.dateOfBirth) : "—"} />
              <Row label="Email" value={user?.email ?? "No email"} />
              <Row label="Last active" value={user?.lastActive ? fmtAgo(user.lastActive) : "Never signed in"} />
              {student.status === "graduated" && (
                <>
                  <Row label="Graduated" value={[student.graduatedOn && fmtDate(student.graduatedOn), student.cohortLabel].filter(Boolean).join(" · ") || "—"} />
                  <Row label="Alumni access" value={student.alumniAccessUntil ? `Until ${fmtDate(student.alumniAccessUntil)}` : "None"} />
                </>
              )}
              <div className="border-t pt-3">
                <p className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <UserRound className="size-3.5" /> Guardian
                </p>
                <p className="font-medium">{student.guardianName}</p>
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <Phone className="size-3.5" /> {student.guardianPhone}
                </p>
              </div>
            </CardContent>
          </Card>
          <TransferOutCard student={student} />
          <TransferInCard student={student} />
          <SignInNames userId={student.userId} />
          <GuardianCard studentId={student.id} />
          <Card>
            <CardHeader>
              <CardTitle>This session</CardTitle>
              <CardDescription>{d.session.label}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Meter label="Overall score" value={avgOverall} suffix={avgOverall != null ? ` · ${gradeLetter(avgOverall).letter}` : ""} />
              <Meter label="School attendance" value={phys.length ? rate(phys) : null} />
              <Meter label="Live class attendance" value={live.length ? rate(live) : null} />
            </CardContent>
          </Card>
          {history.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  <History className="size-4" /> Class history
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {history.map(({ p, session, value }) => (
                  <Row key={p.id} label={sessionLabel(session, db.academicYears)} value={value} />
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <Tabs defaultValue="subjects">
          <TabsList variant="line">
            <TabsTrigger value="subjects">Subjects ({courses.length})</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
          </TabsList>
          <TabsContent value="subjects">
            <Card>
              <CardContent className="divide-y">
                {courses.length === 0 && <EmptyState title="Not registered for any subjects" className="border-0" />}
                {courses.map(({ course, window, perf, progress }) => (
                  <div key={`${course.id}:${window?.until ?? ""}`} className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-[1fr_140px_120px] sm:items-center">
                    <div>
                      <p className="font-medium">{d.byId.subject.get(course.subjectId)?.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {teacherName(d.byId.teacher.get(course.teacherId))}
                        {window?.until ? ` · ${d.byId.class.get(course.classId)?.name ?? ""}, until ${fmtDate(window.until)}` : window?.from ? ` · from ${fmtDate(window.from)}` : ""}
                      </p>
                    </div>
                    <div>
                      <p className="mb-1 text-xs text-muted-foreground">Content progress</p>
                      <Progress value={progress} />
                    </div>
                    <div className="text-right">
                      {perf.overall != null ? (
                        <>
                          <p className="text-lg font-semibold tabular-nums">{perf.overall.toFixed(0)}%</p>
                          <p className="text-xs text-muted-foreground">{gradeLetter(perf.overall).letter} · {gradeLetter(perf.overall).remark}</p>
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground">No grades yet</p>
                      )}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="activity">
            <Card>
              <CardContent className="divide-y">
                {subs.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No submissions yet.</p>}
                {subs.slice(0, 30).map((s) => {
                  const a = d.byId.assessment.get(s.assessmentId);
                  return (
                    <div key={s.id} className="flex items-center gap-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{a?.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {d.byId.course.get(a?.courseId ?? "")?.title} · submitted {fmtDateTime(s.submittedAt)}
                        </p>
                      </div>
                      {s.score != null ? <span className="font-semibold tabular-nums">{s.score}/{a?.totalMarks}</span> : <StatusBadge status={s.status} />}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="attendance">
            <StudentLiveSummary studentId={student.id} title="Live class attendance" />
            <Card>
              <CardContent className="divide-y">
                {attendance.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No attendance records.</p>}
                {[...attendance].sort((a, b) => b.date.localeCompare(a.date)).map((a) => (
                  <div key={a.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-28 shrink-0 tabular-nums">{fmtDate(a.date)}</span>
                    <span className="flex-1 text-muted-foreground">{a.kind === "live" ? `Live: ${d.liveSessions.find((l) => l.id === a.liveSessionId)?.title}` : "School day"}{a.durationMinutes ? ` · ${a.durationMinutes} min` : ""}</span>
                    <StatusBadge status={a.status} />
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit student</DialogTitle>
          </DialogHeader>
          <StudentForm
            rulesFor={() => rules}
            takenEmails={new Set(db.users.flatMap((u) => (u.id !== student.userId && u.email ? [u.email.toLowerCase()] : [])))}
            initial={{ ...student, email: user?.email }}
            classes={d.classes}
            showClass={false}
            takenIndexes={takenIndexNumbers(allStudents, schools, student.id)}
            onCancel={() => setEditOpen(false)}
            onSubmit={(v) => {
              const st = useStore.getState();
              const { email, classId, studentNumber, ...rest } = v;
              void [classId, studentNumber];
              st.update("students", student.id, rest);
              st.update("users", student.userId, { name: `${v.firstName} ${v.lastName}`, email: email || undefined });
              st.audit({ schoolId: d.schoolId, action: "Student updated", target: `${v.firstName} ${v.lastName}`, category: "user" });
              toast.success("Student updated");
              setEditOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
      <ChangeClassDialog student={student} open={changing} onOpenChange={setChanging} />
      <TransferOutDialog student={student} open={transferring} onOpenChange={setTransferring} />
      <SignInSlipsDialog open={slipOpen} onOpenChange={setSlipOpen} schoolId={student.schoolId} studentIds={[student.id]} />
      <ConfirmDialog
        open={reinstating}
        onOpenChange={setReinstating}
        title={`Reinstate ${studentName(student)}?`}
        description={student.status === "graduated" ? "The graduation is removed and the student becomes a current student again, able to sign in. Place them in a class for the session they return to." : "The student becomes a current student again and can sign in. Place them in a class for the session they return to."}
        confirmLabel="Reinstate"
        onConfirm={() => {
          reinstateStudent(student.id);
          toast.success(`${studentName(student)} reinstated`);
        }}
      />
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="truncate text-right">{value}</span>
    </div>
  );
}

function Meter({ label, value, suffix = "" }: { label: string; value: number | null; suffix?: string }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-sm">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{value == null ? "—" : `${value.toFixed(0)}%${suffix}`}</span>
      </div>
      <Progress value={value ?? 0} />
    </div>
  );
}
