"use client";

import { useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused } from "@/lib/api/workspace";
import { loadState, type LoadState } from "@/lib/sources/load";
import type { NotificationKind } from "@/lib/types";

/**
 * The push log (cpback GET platform/push-outbox), newest first: every push
 * notification, one row per device. Only on the server: in the demo, device
 * notifications are shown by the page itself and nothing is sent.
 */
export interface PushLogRow {
  id: string;
  person?: string;
  username?: string;
  school?: string;
  device?: string;
  platform: string;
  kind: NotificationKind;
  title: string;
  body: string;
  status: "queued" | "sent" | "failed";
  failure?: string;
  at: string;
}

export function usePushLog(): { state: LoadState; rows: PushLogRow[]; more?: () => void } {
  const list = useInfiniteQuery({
    queryKey: ["platform", "push-outbox"],
    queryFn: async ({ pageParam }) => unwrap(api.GET("/v1/platform/push-outbox", { params: { query: { per_page: 100, ...(pageParam ? { cursor: pageParam } : {}) } } })),
    initialPageParam: "",
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
    enabled: usesApi("schools"),
    retry: retryUnlessRefused,
  });
  const rows = useMemo(
    () =>
      (list.data?.pages ?? []).flatMap((p) =>
        p.data.map((m): PushLogRow => ({
          id: m.id,
          person: m.user?.name,
          username: m.user?.username ?? undefined,
          school: m.school?.short_name,
          device: m.device ?? undefined,
          platform: m.platform,
          kind: m.kind as NotificationKind,
          title: m.title,
          body: m.body,
          status: m.status as PushLogRow["status"],
          failure: m.failure ?? undefined,
          at: m.sent_at ?? m.queued_at,
        })),
      ),
    [list.data],
  );
  return { state: loadState(true, list), rows, more: list.hasNextPage ? () => void list.fetchNextPage() : undefined };
}
