"use client";

import { SignInNames } from "@/components/common/sign-in-names";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { BookOpen, ClipboardCheck, Clock, FileText, KeyRound, Pencil, Video, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { StatusBadge } from "@/components/common/status-badge";
import { UserAvatar } from "@/components/common/user-avatar";
import { StatCard } from "@/components/dashboard/stat-card";
import { TeacherForm } from "@/components/forms/people-forms";
import { RequirePermission } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/api/load-state";
import { useCurrentUser, useScope } from "@/lib/session";
import { useTeacherSource } from "@/lib/sources/teachers";
import { useStore } from "@/lib/store";
import { useRun } from "@/lib/use-run";
import { openConversation } from "@/lib/communication";
import { fmtAgo } from "@/lib/helpers";

export default function TeacherDetailPage() {
  return (
    <RequirePermission perm="teachers.view">
      <TeacherDetail />
    </RequirePermission>
  );
}

/** Teacher profile with activity analytics (spec section 49). */
function TeacherDetail() {
  const { id } = useParams<{ id: string }>();
  const { school, session } = useScope();
  const { state, teacher, takenEmails, courses, studentCount, activity, everyoneDownloads, update, setDownloads, signInEmail } = useTeacherSource(id);
  const [busy, run] = useRun();
  const me = useCurrentUser();
  // Messages are still on the demo's own data: on the server there's nobody to find here.
  const user = useStore((s) => s.users.find((u) => u.id === teacher?.userId));
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!teacher) return <EmptyState title="Teacher not found" action={<Button onClick={() => router.push("/school/teachers")}>Back to teachers</Button>} />;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Teachers", href: "/school/teachers" }, { label: `${teacher.title} ${teacher.lastName}` }]}
        title={
          <span className="flex items-center gap-3">
            <UserAvatar name={`${teacher.firstName} ${teacher.lastName}`} color={teacher.avatarColor} src={teacher.avatarUrl} size="lg" />
            <span>
              {teacher.title} {teacher.firstName} {teacher.lastName}
              <span className="mt-1 flex flex-wrap items-center gap-2 text-sm font-normal text-muted-foreground">
                <code>{teacher.staffNumber}</code> · {teacher.specialization} · <StatusBadge status={teacher.status} />
              </span>
            </span>
          </span>
        }
        actions={
          <>
            {user && (
              <Button variant="outline" onClick={() => router.push(`/profile/${user.id}`)}>
                View profile page
              </Button>
            )}
            {user && me && user.id !== me.user.id && (
              <Button variant="outline" onClick={() => router.push(`/messages?c=${openConversation(me.user, user)}`)}>
                <MessageSquare /> Message
              </Button>
            )}
            {signInEmail && me?.can("users.update") && (
              <Button variant="outline" disabled={busy} onClick={() => run(async () => toast.success(await signInEmail.send(), { description: teacher.email }))}>
                <KeyRound /> {signInEmail.label}
              </Button>
            )}
            {me?.can("teachers.update") && (
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil /> Edit
              </Button>
            )}
          </>
        }
      />
      {me?.can("teachers.update") && (
        // Recordings are watch-only for teachers unless an administrator allows downloading (spec section 34.2).
        <Card className="mb-4">
          <CardContent className="flex items-center justify-between gap-4">
            <span>
              <span className="block text-sm font-medium">Allow downloading class recordings</span>
              <span className="text-xs text-muted-foreground">
                {everyoneDownloads ? "Every teacher can already download recordings (school setting in Settings → Content protection)." : teacher.canDownloadRecordings ? `On: ${teacher.title} ${teacher.lastName} can download recordings of their classes.` : `Off: ${teacher.title} ${teacher.lastName} can watch recordings of their classes on the platform but not download them.`}
              </span>
            </span>
            <Switch
              checked={!!teacher.canDownloadRecordings || everyoneDownloads}
              disabled={everyoneDownloads || busy}
              aria-label="Allow downloading class recordings"
              onCheckedChange={(v) =>
                run(async () => {
                  await setDownloads(v);
                  toast.success(v ? `${teacher.title} ${teacher.lastName} can now download class recordings` : `${teacher.title} ${teacher.lastName}'s recordings are watch-only`);
                })
              }
            />
          </CardContent>
        </Card>
      )}
      {activity && <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Classes conducted" value={activity.conducted} icon={Video} tone="rose" />
        <StatCard label="Live teaching hours" value={activity.hours.toFixed(1)} icon={Clock} tone="amber" />
        <StatCard label="Content created" value={activity.content} icon={FileText} tone="blue" />
        <StatCard label="Assessments created" value={activity.assessments} icon={ClipboardCheck} tone="violet" />
        <StatCard label="Grades entered" value={activity.graded} icon={BookOpen} tone="green" />
        <StatCard label="Last login" value={<span className="text-base">{teacher.lastActive ? fmtAgo(teacher.lastActive) : "Never"}</span>} tone="teal" />
      </div>}
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_360px]">
      <Card>
        <CardHeader>
          <CardTitle>Teaching load — {session.label}</CardTitle>
          {studentCount !== null && <CardDescription>{studentCount} students across {courses.length} courses</CardDescription>}
        </CardHeader>
        <CardContent>
          {courses.length === 0 ? (
            <EmptyState title="No subjects assigned" description="Assign this teacher to subjects from the Subjects page." className="border-0" />
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((c) => (
                <div key={c.id} className="rounded-lg border p-3">
                  <p className="font-medium">{c.title}</p>
                  {c.details && <p className="text-xs text-muted-foreground">{c.details}</p>}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
        <SignInNames userId={teacher.userId} person={{ username: teacher.username, email: teacher.email, staffNumber: teacher.staffNumber }} />
      </div>
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit teacher</DialogTitle>
          </DialogHeader>
          <TeacherForm
            initial={teacher}
            countryId={school?.countryId}
            takenEmails={takenEmails}
            onCancel={() => setEditOpen(false)}
            onSubmit={(v) =>
              run(async () => {
                await update(v);
                toast.success("Teacher updated");
                setEditOpen(false);
              })
            }
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
