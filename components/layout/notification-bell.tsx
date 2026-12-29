"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fmtAgo } from "@/lib/helpers";
import { cn } from "@/lib/utils";
import { NOTIFICATION_META } from "@/components/layout/notification-meta";
import { useNotifications } from "@/lib/sources/notifications";
import { openInWorkspace } from "@/lib/workspace-choice";

export function NotificationBell() {
  const { items, unread, markRead, remove } = useNotifications("all", 8);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={<Button variant="ghost" size="icon" className="relative" aria-label={`Notifications (${unread} unread)`} />}>
          <Bell />
          {unread > 0 && <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] leading-4 font-semibold text-white">{unread > 9 ? "9+" : unread}</span>}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[22rem] max-w-[calc(100vw-1rem)] gap-0 p-0">
          <div className="border-b px-3 py-2.5">
            <p className="font-medium">Notifications</p>
            {items.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {unread > 0 && (
                  <button className="text-xs text-primary hover:underline" onClick={() => markRead("all")}>
                    Mark all as read
                  </button>
                )}
                <button
                  className="text-xs text-destructive hover:underline"
                  onClick={() => {
                    setOpen(false);
                    setConfirming(true);
                  }}
                >
                  Delete all
                </button>
              </div>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>}
            {items.slice(0, 8).map((n) => {
              const meta = NOTIFICATION_META[n.kind];
              const isUnread = !n.read;
              return (
                <div key={n.id} className="flex items-start border-b last:border-0 hover:bg-muted/60">
                  <button
                    className="flex min-w-0 flex-1 gap-3 py-2.5 pl-3 text-left"
                    onClick={() => {
                      markRead([n.id]);
                      if (n.href) openInWorkspace(n.href, router.push);
                    }}
                  >
                    <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", meta.bg)}>
                      <meta.icon className={cn("size-4", meta.fg)} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={cn("truncate text-sm", isUnread && "font-semibold")}>{n.title}</span>
                        {isUnread && <span className="size-2 shrink-0 rounded-full bg-primary" />}
                      </span>
                      <span className="line-clamp-2 text-xs text-muted-foreground">{n.body}</span>
                      <span className="text-[11px] text-muted-foreground">{fmtAgo(n.createdAt)}</span>
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="m-1.5 shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label="Delete notification"
                    title="Delete notification"
                    onClick={() => remove([n.id])}
                  >
                    <Trash2 />
                  </Button>
                </div>
              );
            })}
          </div>
          <div className="border-t p-2">
            <Button variant="ghost" className="w-full" onClick={() => router.push("/notifications")}>
              View all notifications
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete all your notifications?"
        description="They are deleted from your list only. This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => remove("all")}
      />
    </>
  );
}
