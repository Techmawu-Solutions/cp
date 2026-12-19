"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { useScope } from "@/lib/session";
import type { ID } from "@/lib/types";

/**
 * The school calendar on the server (spec section 42): session dates, the
 * school's own events, holidays and examinations, and deadlines, for the
 * days on screen; and the school's events, kept by staff who manage the
 * calendar.
 */

export type ApiCalendar = paths["/v1/calendar"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type SchoolEventKind = "event" | "holiday" | "exam";

export interface SchoolEventInput {
  title: string;
  date: string;
  kind: SchoolEventKind;
}

const key = (schoolId: ID | null) => schoolKey(schoolId, "calendar");

/** `from` and `to` are dates (yyyy-MM-dd), at most 100 days apart. */
export function useCalendar(from: string, to: string) {
  const client = useQueryClient();
  const { schoolId, sessionId } = useScope();
  const query = useQuery({
    queryKey: [...key(schoolId), sessionId, from, to],
    queryFn: async () => unwrap(api.GET("/v1/calendar", { headers: scope(schoolId!, sessionId), params: { query: { from, to } } })),
    enabled: usesApi("school") && !!schoolId,
    retry: retryUnlessRefused,
  });
  const refresh = () => client.invalidateQueries({ queryKey: key(schoolId) });
  return {
    query,
    canManage: !!query.data?.meta.can_manage,
    add: async (e: SchoolEventInput) => {
      await unwrap(api.POST("/v1/school-events", { headers: scope(schoolId!, sessionId), body: e }));
      await refresh();
    },
    change: async (id: ID, e: Partial<SchoolEventInput>) => {
      await unwrap(api.PATCH("/v1/school-events/{schoolEvent}", { headers: scope(schoolId!, sessionId), params: { path: { schoolEvent: id } }, body: e }));
      await refresh();
    },
    remove: async (id: ID) => {
      await unwrap(api.DELETE("/v1/school-events/{schoolEvent}", { headers: scope(schoolId!, sessionId), params: { path: { schoolEvent: id } } }));
      await refresh();
    },
  };
}
