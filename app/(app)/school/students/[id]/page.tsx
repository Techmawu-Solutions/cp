"use client";

import { SignInNames } from "@/components/common/sign-in-names";
import { useState } from "react";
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
import { LinkButton } from "@/components/common/link-button";
import { StudentForm } from "@/components/forms/people-forms";
import { RequirePermission } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/api/load-state";
import { usesApi } from "@/lib/api/mode";
import { useGrading } from "@/lib/sources/grading";
import { studentName, useCurrentUser, useScope } from "@/lib/session";
import { useStudentSource } from "@/lib/sources/student";
import { useRun } from "@/lib/use-run";
import { fmtAgo, fmtDate, fmtDateTime } from "@/lib/helpers";
import { StudentLiveSummary } from "@/components/classroom/live-reports";
import { SignInSlipsDialog } from "@/components/school/sign-in-slips";
import { GuardianCard } from "@/components/school/guardian-card";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { reinstateStudent } from "@/lib/actions";
import { api, unwrap } from "@/lib/api/client";
import { refreshSchool, scope } from "@/lib/api/workspace";
import { useQueryClient } from "@tanstack/react-query";
import { useSessionEditable } from "@/components/academic/session-banner";
import { ChangeClassDialog, TransferInCard, TransferOutCard, TransferOutDialog } from "@/components/school/student-moves";

export default function StudentDetailPage() {
  return (
    <RequirePermission perm="students.view">
      <StudentDetail />
    </RequirePermission>
  );
}

function StudentDetail() {
  const { id } = useParams<{ id: string }>();
  const { session } = useScope();
  const { state, student, issuedUsername, platformUsername, email, avatarColor, avatarUrl, lastActive, cls, programme, subjects, history, guardians, learning, form, update, invited, signInEmail, transferOut, transferIn } = useStudentSource(id);
  const [busy, run] = useRun();
  const client = useQueryClient();
  const me = useCurrentUser();
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [reinstating, setReinstating] = useState(false);
  const [slipOpen, setSlipOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const editable = useSessionEditable();
  const { grade } = useGrading();
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!student) return <EmptyState title="Student not found" description="Students are only visible within their own school." action={<Button onClick={() => router.push("/school/students")}>Back to students</Button>} />;
  const rules = form.rulesFor("");
  const attendance = learning?.attendance ?? [];
  const phys = attendance.filter((a) => a.kind === "physical");
  const live = attendance.filter((a) => a.kind === "live");
  const rate = (xs: typeof attendance) => (xs.length ? (xs.filter((a) => a.status === "present" || a.status === "late").length / xs.length) * 100 : 0);
  const marks = subjects.flatMap((s) => (s.overall != null ? [s.overall] : []));
  const avgOverall = marks.length ? marks.reduce((a, b) => a + b, 0) / marks.length : null;
  const onServer = usesApi("school");

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Students", href: "/school/students" }, { label: studentName(student) }]}
        title={
          <span className="flex items-center gap-3">
            <UserAvatar name={studentName(student)} color={avatarColor} src={avatarUrl} size="lg" />
            <span>
              {studentName(student)}
              <span className="mt-1 flex flex-wrap items-center gap-2 text-sm font-normal text-muted-foreground">
                <code>{student.studentNumber}</code>{issuedUsername && <code>· {issuedUsername}</code>} · {cls?.name ?? "Not in a class"} · <StatusBadge status={student.status} />
              </span>
            </span>
          </span>
        }
        actions={
          <>
            {/* Always offered: a student may have no email, or one they can't open (spec section 10.1). */}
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
            {me?.can("users.update") && student.status === "active" && (
              <Button variant="outline" onClick={() => setSlipOpen(true)}>
                <KeyRound /> {invited ? "Sign-in slip" : "Reset password with a code"}
              </Button>
            )}
            {me?.can("users.update") && signInEmail && student.status !== "transferred" && (
              <Button variant="outline" disabled={busy} onClick={() => run(async () => toast.success(await signInEmail.send(), { description: signInEmail.note ?? email }))}>
                <KeyRound /> {signInEmail.label}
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
              {cls && <Row label="Year group" value={cls.level} />}
              {cls && cls.name !== cls.level && <Row label="Class" value={cls.name} />}
              {programme && <Row label="Programme" value={programme} />}
              {/* One number: the index number already holds the JHS index and the admission year. */}
              {rules.indexNumber && (student.indexNumber || !student.jhsIndexNumber) ? (
                <Row label="Index number" value={student.indexNumber ?? "Not recorded"} />
              ) : (
                rules.jhsIndex !== "none" && <Row label={rules.exam.name} value={student.jhsIndexNumber ?? "Not recorded"} />
              )}
              {(rules.ownId || student.schoolSystemId) && <Row label="School ID" value={student.schoolSystemId ?? "Not recorded"} />}
              <Row label="Admission year" value={student.admissionYear ? String(student.admissionYear) : "—"} />
              <Row label="Gender" value={student.gender === "M" ? "Male" : "Female"} />
              <Row label="Date of birth" value={student.dateOfBirth ? fmtDate(student.dateOfBirth) : "—"} />
              <Row label="Email" value={email ?? "No email"} />
              <Row label="Last active" value={lastActive ? fmtAgo(lastActive) : "Never signed in"} />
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
          <TransferOutCard student={student} server={onServer ? transferOut : undefined} />
          <TransferInCard student={student} server={onServer ? transferIn : undefined} />
          <SignInNames userId={student.userId} person={{ username: platformUsername, email, schoolUsername: issuedUsername }} />
          <LinkButton href={`/profile/${student.userId}`} variant="outline" size="sm">
            View profile page
          </LinkButton>
          <GuardianCard student={student} guardians={guardians} />
          {learning && <Card>
            <CardHeader>
              <CardTitle>This session</CardTitle>
              <CardDescription>{session.label}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Meter label="Overall score" value={avgOverall} suffix={avgOverall != null ? ` · ${grade(avgOverall).letter}` : ""} />
              <Meter label="School attendance" value={phys.length ? rate(phys) : null} />
              <Meter label="Live class attendance" value={live.length ? rate(live) : null} />
            </CardContent>
          </Card>}
          {history.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  <History className="size-4" /> Class history
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {history.map((h) => (
                  <Row key={h.id} label={h.session} value={h.value} wrap />
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <Tabs defaultValue="subjects">
          <TabsList variant="line">
            <TabsTrigger value="subjects">Subjects ({subjects.length})</TabsTrigger>
            {learning && <TabsTrigger value="activity">Activity</TabsTrigger>}
            {learning && <TabsTrigger value="attendance">Attendance</TabsTrigger>}
          </TabsList>
          <TabsContent value="subjects">
            <Card>
              <CardContent className="divide-y">
                {subjects.length === 0 && <EmptyState title="Not registered for any subjects" className="border-0" />}
                {subjects.map((s) => (
                  <div key={s.key} className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-[1fr_140px_120px] sm:items-center">
                    <div>
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{s.note}</p>
                    </div>
                    {s.progress !== undefined && (
                      <div>
                        <p className="mb-1 text-xs text-muted-foreground">Content progress</p>
                        <Progress value={s.progress} />
                      </div>
                    )}
                    {s.overall !== undefined && (
                      <div className="text-right">
                        {s.overall != null ? (
                          <>
                            <p className="text-lg font-semibold tabular-nums">{s.overall.toFixed(0)}%</p>
                            <p className="text-xs text-muted-foreground">{grade(s.overall).letter} · {grade(s.overall).remark}</p>
                          </>
                        ) : (
                          <p className="text-xs text-muted-foreground">No grades yet</p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
          {learning && <TabsContent value="activity">
            <Card>
              <CardContent className="divide-y">
                {learning.submissions.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No submissions yet.</p>}
                {learning.submissions.slice(0, 30).map((s) => (
                  <div key={s.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{s.assessment?.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {s.courseTitle} · submitted {fmtDateTime(s.submittedAt)}
                      </p>
                    </div>
                    {s.score != null ? <span className="font-semibold tabular-nums">{s.score}/{s.assessment?.totalMarks}</span> : <StatusBadge status={s.status} />}
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>}
          {learning && <TabsContent value="attendance">
            <StudentLiveSummary studentId={student.id} title="Live class attendance" />
            <Card>
              <CardContent className="divide-y">
                {attendance.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No attendance records.</p>}
                {[...attendance].sort((a, b) => b.date.localeCompare(a.date)).map((a) => (
                  <div key={a.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-28 shrink-0 tabular-nums">{fmtDate(a.date)}</span>
                    <span className="flex-1 text-muted-foreground">{a.kind === "live" ? `Live: ${learning.liveTitle(a.liveSessionId)}` : "School day"}{a.durationMinutes ? ` · ${a.durationMinutes} min` : ""}</span>
                    <StatusBadge status={a.status} />
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>}
        </Tabs>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit student</DialogTitle>
          </DialogHeader>
          <StudentForm
            {...form}
            initial={{ ...student, email }}
            classes={[]}
            showClass={false}
            onCancel={() => setEditOpen(false)}
            onSubmit={(v) =>
              run(async () => {
                await update(v);
                toast.success("Student updated");
                setEditOpen(false);
              })
            }
          />
        </DialogContent>
      </Dialog>
      <ChangeClassDialog student={student} cls={cls} open={changing} onOpenChange={setChanging} />
      <TransferOutDialog student={student} open={transferring} onOpenChange={setTransferring} />
      <SignInSlipsDialog open={slipOpen} onOpenChange={setSlipOpen} schoolId={student.schoolId} target={{ ids: [student.id] }} signedIn={invited ? 0 : 1} />
      <ConfirmDialog
        open={reinstating}
        onOpenChange={setReinstating}
        title={`Reinstate ${studentName(student)}?`}
        description={student.status === "graduated" ? "The graduation is removed and the student becomes a current student again, able to sign in. Place them in a class for the session they return to." : "The student becomes a current student again and can sign in. Place them in a class for the session they return to."}
        confirmLabel="Reinstate"
        onConfirm={() =>
          run(async () => {
            if (usesApi("school")) {
              await unwrap(api.POST("/v1/students/{student}/reinstate", { params: { path: { student: student.id } }, headers: scope(student.schoolId) }));
              await refreshSchool(client, student.schoolId);
            } else reinstateStudent(student.id);
            toast.success(`${studentName(student)} reinstated`);
          })
        }
      />
    </>
  );
}

function Row({ label, value, wrap }: { label: string; value: string; wrap?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className={wrap ? "text-right" : "truncate text-right"}>{value}</span>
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
