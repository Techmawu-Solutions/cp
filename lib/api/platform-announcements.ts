"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { filterQuery, platformAudienceProblem, platformBody, type AnnouncementFilters, type PlatformAudience } from "@/lib/announcements";
import type { OutgoingAnnouncement } from "@/lib/api/announcements";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused } from "@/lib/api/workspace";
import type { ID } from "@/lib/types";

/**
 * Announcements to many schools at once (spec section 41.4.1), for the Super
 * Administrator and, in their own country, a Country Administrator. They are
 * on the server only.
 */

type Get<P extends keyof paths> = paths[P] extends { get: { responses: { 200: { content: { "application/json": infer R } } } } } ? R : never;
export type PlatformAnnouncementRow = Get<"/v1/platform/announcements">["data"][number];
export type AnnouncementCountry = Get<"/v1/platform/announcements/choices">["data"]["countries"][number];

const KEY = ["platform-announcements"] as const;
const enabled = usesApi("schools") && usesApi("school");

export function usePlatformAnnouncements(filters: AnnouncementFilters, page: number) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [...KEY, "list", filters, page],
    queryFn: async () => unwrap(api.GET("/v1/platform/announcements", { params: { query: { ...filterQuery(filters), sender: filters.from || undefined, page } } })),
    enabled,
    retry: retryUnlessRefused,
    placeholderData: keepPreviousData,
    // While one is still going out the count climbs; otherwise a look every minute is enough.
    refetchInterval: (q) => (q.state.data?.data.some((a) => a.sending) ? 5_000 : 60_000),
  });
  const refresh = () => client.invalidateQueries({ queryKey: [...KEY, "list"] });
  return {
    query,
    send: async (a: OutgoingAnnouncement, audience: PlatformAudience) => {
      const { at, requestKey, ...words } = a;
      await unwrap(api.POST("/v1/platform/announcements", { body: { ...words, ...platformBody(audience), scheduled_at: at, request_key: requestKey } }));
      await refresh();
    },
    remove: async (id: ID) => {
      await unwrap(api.DELETE("/v1/platform/announcements/{platformAnnouncement}", { params: { path: { platformAnnouncement: id } } }));
      await refresh();
    },
  };
}

/** The places with a school to announce to, and the kinds of school. */
export function usePlatformChoices() {
  return useQuery({ queryKey: [...KEY, "choices"], queryFn: async () => (await unwrap(api.GET("/v1/platform/announcements/choices"))).data, enabled, retry: retryUnlessRefused });
}

export function useSchoolSearch(words: string) {
  return useQuery({
    queryKey: [...KEY, "schools", words],
    queryFn: async () => (await unwrap(api.GET("/v1/platform/announcements/schools", { params: { query: { search: words } } }))).data,
    enabled: enabled && words.length > 1,
    retry: retryUnlessRefused,
    placeholderData: keepPreviousData,
  });
}

/** How many schools and people an audience is now. */
export function usePlatformReach(audience: PlatformAudience) {
  const body = platformBody(audience);
  return useQuery({
    queryKey: [...KEY, "reach", body],
    queryFn: async () => (await unwrap(api.POST("/v1/platform/announcements/reach", { body }))).data,
    enabled: enabled && platformAudienceProblem(audience) === null,
    retry: retryUnlessRefused,
  });
}
