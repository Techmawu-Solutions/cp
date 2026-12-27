"use client";

import { useMemo } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, unwrap } from "@/lib/api/client";
import { API_MODE, usesApi } from "@/lib/api/mode";
import { retryUnlessRefused } from "@/lib/api/workspace";
import { errorText } from "@/lib/errors";
import { useStore } from "@/lib/store";
import { useCurrentUser, useTenant } from "@/lib/session";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import type { EmailMessage, ID, NotificationKind } from "@/lib/types";

/**
 * The bell and the Notifications page (spec section 41): a person's own
 * notifications and those to everyone at their school, newest first. On the
 * server each arrives in the reader's language; the bell asks every minute.
 */
export interface NotificationView {
  id: ID;
  kind: NotificationKind;
  title: string;
  body: string;
  href?: string;
  createdAt: string;
  read: boolean;
}

/** "unread", a kind, or everything. */
export type NotificationFilter = "all" | "unread" | NotificationKind;

export interface NotificationsSource {
  state: LoadState;
  items: NotificationView[];
  unread: number;
  /** More to show below these (the server's list comes a page at a time). */
  more?: () => void;
  markRead: (ids: ID[] | "all") => void;
  /** Deletes these from the person's own list, or every one the filter shows. */
  remove: (ids: ID[] | "all") => void;
}

export const useNotifications: (filter?: NotificationFilter, limit?: number) => NotificationsSource = API_MODE ? useApiSource : useDemoSource;

/** Every email sent or being sent (System > Email Outbox). */
export interface OutboxEmailView extends EmailMessage {
  status: "queued" | "sent" | "failed";
  failure?: string;
}

export const useEmailOutbox: () => {
  state: LoadState;
  rows: OutboxEmailView[];
  more?: () => void;
} = API_MODE ? useApiOutbox : useDemoOutbox;

function useDemoSource(filter: NotificationFilter = "all"): NotificationsSource {
  const me = useCurrentUser();
  const notifications = useStore((s) => s.notifications);
  const markRead = useStore((s) => s.markRead);
  const deleteNotifications = useStore((s) => s.deleteNotifications);
  const { workspaces } = useTenant();
  const mine = useMemo(() => {
    if (!me) return [];
    const schoolIds = new Set(workspaces.map((w) => w.id));
    return notifications
      .filter((n) => n.userId === me.user.id || (n.userId === null && n.schoolId !== null && schoolIds.has(n.schoolId)))
      .filter((n) => !n.hiddenBy?.includes(me.user.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((n): NotificationView => ({
        id: n.id,
        kind: n.kind,
        title: n.title,
        body: n.body,
        href: n.href,
        createdAt: n.createdAt,
        read: n.readBy.includes(me.user.id),
      }));
  }, [notifications, me, workspaces]);
  const items = mine.filter((n) => (filter === "all" ? true : filter === "unread" ? !n.read : n.kind === filter));
  return {
    state: READY,
    items,
    unread: mine.filter((n) => !n.read).length,
    markRead: (ids) => markRead(ids === "all" ? mine.filter((n) => !n.read).map((n) => n.id) : ids),
    remove: (ids) => deleteNotifications(ids === "all" ? items.map((n) => n.id) : ids),
  };
}

const KEY = ["notifications"] as const;

function useApiSource(filter: NotificationFilter = "all", limit = 30): NotificationsSource {
  const client = useQueryClient();
  const list = useInfiniteQuery({
    queryKey: [...KEY, filter, limit],
    queryFn: async ({ pageParam }) =>
      unwrap(
        api.GET("/v1/notifications", {
          params: {
            query: {
              per_page: limit,
              ...(filter === "all" ? {} : { filter }),
              ...(pageParam ? { cursor: pageParam } : {}),
            },
          },
        }),
      ),
    initialPageParam: "",
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
    refetchInterval: 60_000,
    retry: retryUnlessRefused,
  });
  const unread = useQuery({
    queryKey: [...KEY, "unread"],
    queryFn: async () => (await unwrap(api.GET("/v1/notifications/unread"))).data.unread,
    refetchInterval: 60_000,
    retry: retryUnlessRefused,
  });
  const read = useMutation({
    mutationFn: async (ids: ID[] | "all") =>
      (
        await unwrap(
          api.POST("/v1/notifications/read", {
            body: ids === "all" ? { all: true } : { ids },
          }),
        )
      ).data,
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
  const removal = useMutation({
    mutationFn: async ({ ids, upTo }: { ids: ID[] | "all"; upTo?: ID }) =>
      (
        await unwrap(
          api.POST("/v1/notifications/delete", {
            body: ids === "all" ? { all: true, ...(filter === "all" ? {} : { filter }), ...(upTo ? { up_to: upTo } : {}) } : { ids },
          }),
        )
      ).data,
    onError: (e) => toast.error(errorText(e)),
    // Also after a failure, so what was taken off the screen comes back.
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
  const items = useMemo(
    () =>
      (list.data?.pages ?? []).flatMap((p) =>
        p.data.map((n): NotificationView => ({
          id: n.id,
          kind: n.kind as NotificationKind,
          title: n.title,
          body: n.body,
          href: n.href ?? undefined,
          createdAt: n.created_at,
          read: n.read,
        })),
      ),
    [list.data],
  );
  const unreadCount = unread.data ?? list.data?.pages[0]?.meta.unread ?? 0;
  return {
    state: loadState(true, list),
    items,
    unread: unreadCount,
    more: list.hasNextPage ? () => void list.fetchNextPage() : undefined,
    markRead: (ids) => {
      if (ids !== "all" && !ids.length) return;
      // Shown read at once; the server's answer follows. The lists hold pages; the count is a number.
      const newlyRead = ids === "all" ? unreadCount : items.filter((n) => !n.read && ids.includes(n.id)).length;
      client.setQueriesData<typeof list.data>({ queryKey: KEY, predicate: (q) => q.queryKey[1] !== "unread" }, (old) =>
        old ? { ...old, pages: old.pages.map((p) => ({ ...p, data: p.data.map((n) => (ids === "all" || ids.includes(n.id) ? { ...n, read: true } : n)) })) } : old,
      );
      client.setQueryData<number>([...KEY, "unread"], (old) => Math.max(0, (old ?? 0) - newlyRead));
      read.mutate(ids);
    },
    remove: (ids) => {
      if (!items.length || (ids !== "all" && !ids.length)) return;
      const gone = new Set(ids === "all" ? items.map((n) => n.id) : ids);
      const unreadGone = items.filter((n) => !n.read && gone.has(n.id)).length;
      // Off the screen at once. Newest first, so the first one is the newest the person has seen: later ones stay.
      client.setQueriesData<typeof list.data>({ queryKey: KEY, predicate: (q) => q.queryKey[1] !== "unread" }, (old) =>
        old ? { ...old, pages: old.pages.map((p) => ({ ...p, data: p.data.filter((n) => !gone.has(n.id)) })) } : old,
      );
      client.setQueryData<number>([...KEY, "unread"], (old) => Math.max(0, (old ?? 0) - unreadGone));
      removal.mutate({ ids, upTo: items[0]?.id });
    },
  };
}

function useDemoOutbox() {
  const emails = useStore((s) => s.emails);
  return {
    state: READY,
    rows: useMemo(() => emails.map((e): OutboxEmailView => ({ ...e, status: "sent" })), [emails]),
  };
}

function useApiOutbox() {
  const list = useInfiniteQuery({
    queryKey: ["platform", "email-outbox"],
    queryFn: async ({ pageParam }) =>
      unwrap(
        api.GET("/v1/platform/email-outbox", {
          params: {
            query: {
              per_page: 100,
              ...(pageParam ? { cursor: pageParam } : {}),
            },
          },
        }),
      ),
    initialPageParam: "",
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
    enabled: usesApi("schools"),
    retry: retryUnlessRefused,
  });
  const rows = useMemo(
    () =>
      (list.data?.pages ?? []).flatMap((p) =>
        p.data.map((e): OutboxEmailView => ({
          id: e.id,
          userId: "",
          schoolId: e.school_id,
          to: e.to,
          subject: e.subject,
          body: e.body,
          kind: e.kind as NotificationKind,
          href: e.href ?? undefined,
          sentAt: e.sent_at ?? e.queued_at,
          status: e.status as OutboxEmailView["status"],
          failure: e.failure ?? undefined,
        })),
      ),
    [list.data],
  );
  return {
    state: loadState(usesApi("schools"), list),
    rows,
    more: list.hasNextPage ? () => void list.fetchNextPage() : undefined,
  };
}
