"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageLoading } from "@/components/api/load-state";
import { NOTIFICATION_META } from "@/components/layout/notification-meta";
import { useNotifications, type NotificationFilter } from "@/lib/sources/notifications";
import { openInWorkspace } from "@/lib/workspace-choice";
import { fmtAgo, fmtDateTime } from "@/lib/helpers";
import { cn } from "@/lib/utils";

/** Notifications (spec section 41). */
export default function NotificationsPage() {
  const router = useRouter();
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const { state, items: shown, unread, more, markRead, remove } = useNotifications(filter, 50);
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <PageHeader title="Notifications" description={`${unread} unread`} />
      {(unread > 0 || shown.length > 0) && (
        <div className="mb-4 flex flex-wrap gap-2">
          {unread > 0 && (
            <Button variant="outline" onClick={() => markRead("all")}>
              <CheckCheck /> Mark all as read
            </Button>
          )}
          {shown.length > 0 && (
            <Button variant="outline" onClick={() => setConfirming(true)}>
              <Trash2 /> {filter === "all" ? "Delete all" : "Delete all shown"}
            </Button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={filter === "all" ? "Delete all your notifications?" : "Delete all the notifications in this list?"}
        description="They are deleted from your list only. This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => remove("all")}
      />
      <AppSelect
        className="mb-4 sm:w-60"
        value={filter}
        onChange={(v) => setFilter(v as NotificationFilter)}
        options={[
          { value: "all", label: "All notifications" },
          { value: "unread", label: "Unread" },
          ...Object.entries(NOTIFICATION_META).map(([k, v]) => ({
            value: k,
            label: v.label,
          })),
        ]}
      />
      {state.pending || state.error ? (
        <PageLoading state={state} />
      ) : shown.length === 0 ? (
        <EmptyState title="No notifications" />
      ) : (
        <Card className="gap-0 p-0">
          {shown.map((n) => {
            const meta = NOTIFICATION_META[n.kind];
            const isUnread = !n.read;
            return (
              <div key={n.id} className={cn("flex items-start border-b last:border-0 hover:bg-muted/50", isUnread && "bg-primary/[0.03]")}>
                <button
                  onClick={() => {
                    markRead([n.id]);
                    if (n.href) openInWorkspace(n.href, router.push);
                  }}
                  className="flex min-w-0 flex-1 gap-3 py-3 pl-4 text-left"
                >
                  <span className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full", meta.bg)}>
                    <meta.icon className={cn("size-4", meta.fg)} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={cn("text-sm", isUnread && "font-semibold")}>{n.title}</span>
                      <span className="text-[11px] text-muted-foreground">{meta.label}</span>
                      {isUnread && <span className="size-2 rounded-full bg-primary" />}
                    </span>
                    <span className="block text-sm text-muted-foreground">{n.body}</span>
                    <span className="text-xs text-muted-foreground" title={fmtDateTime(n.createdAt)}>
                      {fmtAgo(n.createdAt)}
                    </span>
                  </span>
                </button>
                <Button variant="ghost" size="icon" className="m-2 shrink-0 text-muted-foreground hover:text-destructive" aria-label="Delete notification" title="Delete notification" onClick={() => remove([n.id])}>
                  <Trash2 />
                </Button>
              </div>
            );
          })}
        </Card>
      )}
      {more && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={more}>
            Show more
          </Button>
        </div>
      )}
    </>
  );
}
