"use client";

import { useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { API_MODE, usesApi } from "@/lib/api/mode";
import { retryUnlessRefused } from "@/lib/api/workspace";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useStore } from "@/lib/store";
import type { ID, SmsMessage } from "@/lib/types";

/**
 * The SMS log (spec section 58.1: every SMS is logged), newest first: guardian
 * alerts and sign-in code texts, with the code blanked out. In the demo the
 * texts are only recorded; on the server they go through each country's SMS
 * partner, which reports back whether they were delivered.
 */
export interface SmsLogRow {
  id: ID;
  schoolId: ID;
  schoolName?: string;
  kind: SmsMessage["kind"];
  to: string;
  body: string;
  status: "queued" | "sent" | "delivered" | "failed";
  failure?: string;
  at: string;
  deliveredAt?: string;
}

export const useSmsLog: () => { state: LoadState; rows: SmsLogRow[]; more?: () => void } = API_MODE ? useApiSmsLog : useDemoSmsLog;

function useDemoSmsLog() {
  const texts = useStore((s) => s.smsMessages);
  return {
    state: READY,
    rows: useMemo(() => [...texts].sort((a, b) => b.sentAt.localeCompare(a.sentAt)).map((m): SmsLogRow => ({ id: m.id, schoolId: m.schoolId, kind: m.kind, to: m.to, body: m.body, status: m.status, at: m.sentAt })), [texts]),
  };
}

function useApiSmsLog() {
  const list = useInfiniteQuery({
    queryKey: ["platform", "sms-outbox"],
    queryFn: async ({ pageParam }) => unwrap(api.GET("/v1/platform/sms-outbox", { params: { query: { per_page: 100, ...(pageParam ? { cursor: pageParam } : {}) } } })),
    initialPageParam: "",
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
    enabled: usesApi("schools"),
    retry: retryUnlessRefused,
  });
  const rows = useMemo(
    () =>
      (list.data?.pages ?? []).flatMap((p) =>
        p.data.map((m): SmsLogRow => ({
          id: m.id,
          schoolId: m.school.id,
          schoolName: m.school.short_name,
          kind: m.kind as SmsMessage["kind"],
          to: m.to,
          body: m.body,
          status: m.status as SmsLogRow["status"],
          failure: m.failure ?? undefined,
          at: m.sent_at ?? m.queued_at,
          deliveredAt: m.delivered_at ?? undefined,
        })),
      ),
    [list.data],
  );
  return { state: loadState(true, list), rows, more: list.hasNextPage ? () => void list.fetchNextPage() : undefined };
}
