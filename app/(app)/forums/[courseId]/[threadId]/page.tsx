"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, Lock, LockOpen, Pin, PinOff, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { UserAvatar } from "@/components/common/user-avatar";
import { RichText } from "@/components/common/rich-text";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageLoading } from "@/components/api/load-state";
import { AuthorUsername } from "@/components/forum/author-username";
import { ThreadPosts } from "@/components/forum/thread-posts";
import { useCurrentUser } from "@/lib/session";
import { useForumThread, type ForumAuthor } from "@/lib/sources/forums";
import { fmtAgo, plural } from "@/lib/helpers";
import { cn } from "@/lib/utils";
import { RichTextEditor } from "@/components/common/rich-text-editor";

export default function ThreadPage() {
  const { courseId, threadId } = useParams<{ courseId: string; threadId: string }>();
  const me = useCurrentUser();
  const router = useRouter();
  const view = useForumThread(courseId, threadId);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState<{ kind: "thread" | "post"; id: string } | null>(null);

  // Seen once it has loaded, and again whenever it changes while open.
  const { thread, markRead } = view;
  const seen = thread ? `${thread.id}:${view.posts.length}` : "";
  useEffect(() => {
    if (seen && !view.denied) markRead();
    // markRead changes with every render; what matters is what has been seen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, view.denied]);

  if (!me) return null;
  if (view.state.pending || view.state.error) return <PageLoading state={view.state} />;
  if (view.denied) return <EmptyState icon={ShieldAlert} title="You can't view this forum" description="Forums are private to their class and subject." action={<Button onClick={() => router.push("/forums")}>Back to forums</Button>} className="mt-10" />;
  if (view.missing || !thread) return <EmptyState title="Thread not found" description="It may have been removed by the teacher." action={<Button onClick={() => router.push(`/forums/${courseId}`)}>Back to forum</Button>} className="mt-10" />;

  const { posts, writable, canModerate: moderator } = view;
  const forumName = `${view.subjectName} — ${view.className}`;

  const renderPost = ({ id, author, body, createdAt, original }: { id: string; author: ForumAuthor; body: string; createdAt: string; original?: boolean }) => {
    const accepted = thread.acceptedPostId === id;
    return (
      <Card key={id} className={cn(accepted && "ring-2 ring-emerald-500/50")}>
        <CardContent className="flex gap-3">
          <UserAvatar name={author.name} color={author.avatarColor} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">
                {author.name}
                <AuthorUsername author={author} schoolId={view.schoolId} />
              </span>
              {author.teacher && <Badge variant="secondary">Teacher</Badge>}
              {accepted && (
                <Badge className="gap-1 bg-emerald-600 text-white">
                  <CheckCircle2 /> Accepted answer
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">{fmtAgo(createdAt)}</span>
            </div>
            <div className="mt-1 text-sm">
              <RichText text={body} />
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {!original && view.canAccept && !accepted && (
                <Button size="xs" variant="ghost" onClick={async () => (await view.accept(id)) && toast.success("Marked as the answer")}>
                  <CheckCircle2 /> Accept answer
                </Button>
              )}
              {view.canDelete(author.id) && (
                <Button size="xs" variant="ghost" className="text-destructive" onClick={() => setDeleting({ kind: original ? "thread" : "post", id })}>
                  <Trash2 /> Delete
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Forums", href: "/forums" }, { label: forumName, href: `/forums/${courseId}` }, { label: thread.title }]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {thread.pinned && <Pin className="size-5 text-primary" />}
            {thread.locked && <Lock className="size-5 text-muted-foreground" />}
            {thread.title}
          </span>
        }
        actions={
          moderator && (
            <>
              <Button variant="outline" size="sm" onClick={async () => (await view.setPinned(!thread.pinned)) && toast.success(thread.pinned ? "Unpinned" : "Pinned to top")}>
                {thread.pinned ? <PinOff /> : <Pin />} {thread.pinned ? "Unpin" : "Pin"}
              </Button>
              <Button variant="outline" size="sm" onClick={async () => (await view.setLocked(!thread.locked)) && toast.success(thread.locked ? "Thread unlocked" : "Thread locked")}>
                {thread.locked ? <LockOpen /> : <Lock />} {thread.locked ? "Unlock" : "Lock"}
              </Button>
            </>
          )
        }
      />
      <div className="mx-auto max-w-3xl space-y-3">
        {posts.length > 0 && <p className="px-1 text-xs font-medium text-muted-foreground">{plural(posts.length, "reply", "replies")}</p>}
        <ThreadPosts
          original={renderPost({ id: thread.id, author: thread.author, body: thread.body, createdAt: thread.createdAt, original: true })}
          replies={posts.map((p) => renderPost(p))}
        />
        {view.canReply ? (
          <Card>
            <CardContent>
              <form
                className="space-y-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!reply.trim()) return;
                  setSending(true);
                  const done = await view.reply(reply);
                  setSending(false);
                  if (!done) return;
                  setReply("");
                  toast.success("Reply posted");
                }}
              >
                <RichTextEditor value={reply} onChange={setReply} placeholder="Write a reply…" minHeight="7rem" ariaLabel="Reply" />
                <div className="flex justify-end">
                  <Button type="submit" disabled={!reply.trim() || sending}>
                    Post reply
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : (
          <p className="rounded-lg border bg-muted/40 px-3 py-2 text-center text-sm text-muted-foreground">{!writable ? "This forum is from a closed academic session, so it's read-only." : thread.locked ? "This thread is locked by the teacher." : "Only the class and its teacher can reply."}</p>
        )}
      </div>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting?.kind === "thread" ? "Delete this thread?" : "Delete this reply?"}
        description={deleting?.kind === "thread" ? "The thread and all its replies will be removed." : "This reply will be removed."}
        destructive
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deleting?.kind === "thread") {
            if (!(await view.deleteThread())) return;
            router.push(`/forums/${courseId}`);
          } else if (deleting) {
            if (!(await view.deletePost(deleting.id))) return;
          }
          toast.success("Deleted");
        }}
      />
    </>
  );
}
