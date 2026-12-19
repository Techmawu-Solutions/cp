"use client";

import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { retryUnlessRefused } from "@/lib/api/workspace";
import { loadState } from "@/lib/sources/load";
import type { TableQuery } from "@/components/tables/data-table";
import type { AuditLog } from "@/lib/types";

/**
 * The Audit Logs pages on the server (spec section 50; cpback GET
 * audit-logs): newest first, searched and filtered there, 50 at a time. The
 * server decides whose entries the viewer sees: everything, a country's
 * schools, or one school.
 */

export const AUDIT_PAGE = 50;

type Category = AuditLog["category"];

/** The search waits for typing to pause. */
export function useSettled(text: string, ms = 300) {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const t = setTimeout(() => setSettled(text), ms);
    return () => clearTimeout(t);
  }, [text, ms]);
  return settled;
}

export function useServerAuditLogs(query: TableQuery) {
  const search = useSettled(query.search.trim());
  const picked = (key: string) => (query.filters[key] && query.filters[key] !== "__all" ? query.filters[key] : undefined);
  const asked = {
    ...(search ? { q: search } : {}),
    ...(picked("cat") ? { category: picked("cat") as Category } : {}),
    ...(picked("range") ? { days: Number(picked("range")) } : {}),
    ...(picked("school") ? { school_id: picked("school") } : {}),
  };
  const list = useInfiniteQuery({
    queryKey: ["audit-logs", JSON.stringify(asked)],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/v1/audit-logs", { params: { query: { ...asked, per_page: AUDIT_PAGE, ...(pageParam ? { cursor: pageParam } : {}) } }, signal })),
    initialPageParam: "",
    getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
    placeholderData: keepPreviousData,
    retry: retryUnlessRefused,
  });
  const rows = useMemo(
    () =>
      (list.data?.pages ?? []).flatMap((p) =>
        p.data.map((l): AuditLog => ({
          id: l.id,
          at: l.at,
          actorId: l.actor_id ?? "",
          actorName: l.actor_name,
          schoolId: l.school_id,
          category: l.category as Category,
          action: l.action,
          target: l.target,
        })),
      ),
    [list.data],
  );
  return {
    state: loadState(true, list),
    rows,
    more: list.hasNextPage ? () => void list.fetchNextPage() : undefined,
    loadingMore: list.isFetchingNextPage,
  };
}
