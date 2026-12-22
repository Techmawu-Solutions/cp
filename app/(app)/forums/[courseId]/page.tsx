"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, CircleHelp, Lock, MessageCircle, Pin, Plus, ShieldAlert, Users } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { UserAvatar } from "@/components/common/user-avatar";
import { Field } from "@/components/forms/field";
import { PageLoading } from "@/components/api/load-state";
import { useCurrentUser } from "@/lib/session";
import { useForum } from "@/lib/sources/forums";
import { AuthorUsername } from "@/components/forum/author-username";
import { fmtAgo } from "@/lib/helpers";
import { cn } from "@/lib/utils";
import { RichTextEditor } from "@/components/common/rich-text-editor";

export default function ForumPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const me = useCurrentUser();
  const router = useRouter();
  const forum = useForum(courseId);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isQuestion, setIsQuestion] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  if (!me) return null;
  if (forum.state.pending || forum.state.error) return <PageLoading state={forum.state} />;
  if (forum.denied)
    return <EmptyState icon={ShieldAlert} title="You can't view this forum" description="Forums are only open to the students registered for that class and subject, their teacher, and school administrators." action={<Button onClick={() => router.push("/forums")}>Back to forums</Button>} className="mt-10" />;

  const { subjectName, className, threads, role, canPost } = forum;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Forums", href: "/forums" }, { label: `${subjectName} — ${className}` }]}
        title={`${subjectName} — ${className}`}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-1">
              <Users className="size-3.5" /> {forum.members} students + {forum.teacherName}
            </span>
            <span className="flex items-center gap-1">
              <Lock className="size-3.5" /> Private to this class and subject
            </span>
          </span>
        }
        actions={
          canPost && (
            <Button onClick={() => setOpen(true)}>
              <Plus /> New thread
            </Button>
          )
        }
      />
      {!forum.writable && <p className="mb-4 rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">This forum is from a closed academic session. You can read it, but nothing can be posted or changed.</p>}
      {forum.writable && role === "observer" && <p className="mb-4 rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">You&apos;re viewing this forum as a school administrator. Only the class and teacher can post.</p>}
      {threads.length === 0 ? (
        <EmptyState icon={MessageCircle} title="No threads yet" description="Start the conversation — ask a question or share something useful." />
      ) : (
        <Card className="gap-0 p-0">
          {threads.map((t) => (
            <Link key={t.id} href={`/forums/${courseId}/${t.id}`} className="flex gap-3 border-b px-4 py-3 last:border-0 hover:bg-muted/40">
              <UserAvatar name={t.author.name} color={t.author.avatarColor} size="sm" className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {t.pinned && <Pin className="size-3.5 text-primary" aria-label="Pinned" />}
                  {t.locked && <Lock className="size-3.5 text-muted-foreground" aria-label="Locked" />}
                  <span className={cn("text-sm", t.unread ? "font-semibold" : "font-medium")}>{t.title}</span>
                  {t.isQuestion &&
                    (t.answered ? (
                      <Badge variant="secondary" className="gap-1 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 /> Answered
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="gap-1">
                        <CircleHelp /> Question
                      </Badge>
                    ))}
                  {t.unread && <span className="size-2 rounded-full bg-primary" aria-label="Unread" />}
                </div>
                <p className="line-clamp-1 text-sm text-muted-foreground">{t.excerpt}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t.author.name}
                  <AuthorUsername author={t.author} schoolId={forum.schoolId} /> · {fmtAgo(t.createdAt)}
                </p>
              </div>
              <div className="hidden shrink-0 text-right text-xs text-muted-foreground sm:block">
                <p className="flex items-center justify-end gap-1">
                  <MessageCircle className="size-3.5" /> {t.replies}
                </p>
                <p>{fmtAgo(t.lastActivityAt)}</p>
              </div>
            </Link>
          ))}
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New thread</DialogTitle>
            <DialogDescription>
              Visible only to {className} students taking {subjectName} and their teacher.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (title.trim().length < 5) return setErr("Give your thread a clear title (at least 5 characters).");
              if (body.trim().length < 5) return setErr("Add some detail to your post.");
              setSending(true);
              const id = await forum.start({ title, body, isQuestion });
              setSending(false);
              if (!id) return;
              toast.success("Thread posted");
              setOpen(false);
              setTitle("");
              setBody("");
              router.push(`/forums/${courseId}/${id}`);
            }}
          >
            <Field label="Title" htmlFor="t-title" required>
              <Input id="t-title" value={title} onChange={(e) => (setTitle(e.target.value), setErr(null))} maxLength={120} />
            </Field>
            <Field label="Message" htmlFor="t-body" required>
              <RichTextEditor id="t-body" value={body} onChange={(v) => (setBody(v), setErr(null))} minHeight="10rem" />
            </Field>
            <label className="flex items-center justify-between gap-3 text-sm">
              This is a question that needs an answer
              <Switch checked={isQuestion} onCheckedChange={setIsQuestion} />
            </label>
            {err && <p className="text-sm text-destructive">{err}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={sending}>
                Post thread
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
