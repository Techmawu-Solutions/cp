"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, unwrap } from "@/lib/api/client";
import { passingProblem } from "@/lib/api/import-wait";
import { retryUnlessRefused } from "@/lib/api/workspace";

/** Clear Data on the server (spec section 4.2; cpback platform/clear), the Super Administrator's only. */

type Paths = import("@/lib/api/schema").paths;
export type ClearPreview = Paths["/v1/platform/clear/preview"]["post"]["responses"][200]["content"]["application/json"]["data"];
type ClearKey = NonNullable<Paths["/v1/platform/clear"]["post"]["requestBody"]>["content"]["application/json"]["items"][number];
export type Keep = { users: string[]; roles: string[] };

const KEY = ["platform", "clear"] as const;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function useClearPreview(keep: Keep) {
  return useQuery({
    queryKey: [...KEY, keep],
    queryFn: async () => (await unwrap(api.POST("/v1/platform/clear/preview", { body: { keep_users: keep.users, keep_roles: keep.roles } }))).data,
    placeholderData: keepPreviousData,
    // The numbers decide what someone deletes: never old ones.
    staleTime: 0,
    retry: retryUnlessRefused,
  });
}

/** Finds people to keep; asks only once something is typed. */
export function usePeopleSearch(q: string) {
  return useQuery({
    queryKey: ["platform", "users", "keep", q],
    queryFn: async ({ signal }) => (await unwrap(api.GET("/v1/platform/users", { params: { query: { q, per_page: 8 } }, signal }))).data,
    enabled: q.length > 1,
    placeholderData: keepPreviousData,
    retry: retryUnlessRefused,
  });
}

export function useClearRoles() {
  return useQuery({
    queryKey: ["platform", "users", "roles"],
    queryFn: async () => (await unwrap(api.GET("/v1/platform/users/roles"))).data,
    staleTime: 5 * 60_000,
    retry: retryUnlessRefused,
  });
}

export type ClearProgress = "waiting" | "running" | null;

/** Starts the deletion and follows it to the end; resolves with what went. */
export function useClearData() {
  const client = useQueryClient();
  const [progress, setProgress] = useState<ClearProgress>(null);
  const run = async (items: string[], keep: Keep, password: string, started: () => void) => {
    const { task_id } = (await unwrap(api.POST("/v1/platform/clear", { body: { items: items as ClearKey[], keep_users: keep.users, keep_roles: keep.roles, password } }))).data;
    setProgress("running");
    started();
    const began = Date.now();
    try {
      for (;;) {
        await sleep(1500);
        let state;
        try {
          state = (await unwrap(api.GET("/v1/platform/clear/{task}", { params: { path: { task: task_id } } }))).data;
        } catch (e) {
          if (passingProblem(e)) continue;
          throw e;
        }
        if (state.status === "done") return state;
        if (state.status === "failed") throw new Error(state.error ?? "Something went wrong and nothing was deleted. Try again.");
        setProgress(state.status === "queued" && Date.now() - began > 15_000 ? "waiting" : "running");
      }
    } finally {
      setProgress(null);
      // Any page may be showing something that has gone.
      void client.invalidateQueries();
    }
  };
  return { run, progress };
}
