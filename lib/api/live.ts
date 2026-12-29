"use client";

import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { useScope } from "@/lib/session";
import type { ID } from "@/lib/types";

/**
 * Live classes on the server (spec sections 31 to 33, cpback Phase 6a): the
 * schedule, each class's life from start to end, the waiting room, the host's
 * controls and attendance. Lists refresh every half minute; the lobby and the
 * room ask more often while someone waits (no Reverb yet, so this polls).
 */

export type LiveRow = paths["/v1/live-classes"]["get"]["responses"][200]["content"]["application/json"]["data"][number];
export type LiveMeta = paths["/v1/live-classes"]["get"]["responses"][200]["content"]["application/json"]["meta"];
export type JoinAnswer = paths["/v1/live-classes/{live}/join"]["post"]["responses"][200]["content"]["application/json"]["data"];
export type LobbyState = paths["/v1/live-classes/{live}/lobby"]["get"]["responses"][200]["content"]["application/json"]["data"];
export type AttendanceRow = paths["/v1/live-classes/{live}/attendance"]["get"]["responses"][200]["content"]["application/json"]["data"][number];

export interface LiveInput {
  title: string;
  description: string | null;
  scheduled_at: string;
  duration_minutes: number;
  waiting_room: boolean;
}

const key = (schoolId: ID | null) => schoolKey(schoolId, "live-classes");
const path = (live: ID) => ({ params: { path: { live } } });

/** The classes the reader sees in the session; `courseId` narrows it to one course. */
export function useLiveClasses(courseId?: ID) {
  const { schoolId, sessionId } = useScope();
  const query = useQuery({
    queryKey: [...key(schoolId), "list", sessionId, courseId ?? null],
    queryFn: async () => unwrap(api.GET("/v1/live-classes", { headers: scope(schoolId!, sessionId), params: { query: courseId ? { course_id: courseId } : {} } })),
    enabled: usesApi("school") && !!schoolId && !!sessionId,
    refetchInterval: 30_000,
    retry: retryUnlessRefused,
  });
  return { query, rows: query.data?.data ?? [], meta: query.data?.meta };
}

/**
 * The classes running now, for the side menu, the student's dashboard and the
 * subject cards (spec section 30.2). Every open page asks, so it asks for these alone.
 */
export function useLiveRunning(enabled: boolean) {
  const { schoolId, sessionId } = useScope();
  return useQuery({
    queryKey: [...key(schoolId), "running", sessionId],
    queryFn: async () => (await unwrap(api.GET("/v1/live-classes", { headers: scope(schoolId!, sessionId), params: { query: { status: "live" } } }))).data,
    enabled: enabled && usesApi("school") && !!schoolId && !!sessionId,
    refetchInterval: 30_000,
    retry: retryUnlessRefused,
  });
}

/** The same in the workspaces a student isn't in at the moment, less often. One with no session open (between batches) has none, and isn't asked again. */
export function useLiveRunningElsewhere(schoolIds: ID[]) {
  return useQueries({
    queries: schoolIds.map((id) => ({
      queryKey: [...key(id), "running", null],
      queryFn: async () => (await unwrap(api.GET("/v1/live-classes", { headers: scope(id), params: { query: { status: "live" } } }))).data,
      enabled: usesApi("school"),
      refetchInterval: (q: { state: { status: string } }) => (q.state.status === "error" ? (false as const) : 60_000),
      retry: retryUnlessRefused,
    })),
    combine: runningElsewhere,
  });
}

/** Kept outside the hook, so the combined answer only changes when an answer does. */
const runningElsewhere = (answers: { data?: LiveRow[] }[]) => answers.map((a) => a.data ?? []);

/** How many classes run now in every school, for the Super Administrator's menu. */
export function useLiveRunningEverywhere(enabled: boolean) {
  return useQuery({
    queryKey: ["platform", "live", "running"],
    queryFn: async () => (await unwrap(api.GET("/v1/platform/live", { params: { query: { status: "live", per_page: 1 } } }))).meta.total,
    enabled: enabled && usesApi("schools"),
    refetchInterval: 60_000,
    retry: retryUnlessRefused,
  });
}

/** One class, asked for every `every` ms (the lobby and the room). */
export function useLiveClass(id: ID, every = 10_000) {
  const { schoolId } = useScope();
  const query = useQuery({
    queryKey: [...key(schoolId), "one", id],
    queryFn: async () => unwrap(api.GET("/v1/live-classes/{live}", { headers: scope(schoolId!), ...path(id) })),
    enabled: usesApi("school") && !!schoolId,
    refetchInterval: every,
    retry: retryUnlessRefused,
  });
  return { query, live: query.data?.data, meta: query.data?.meta };
}

/** Who is waiting and who was removed (the host), every 5 seconds. */
export function useLobby(id: ID, enabled: boolean) {
  const { schoolId } = useScope();
  const query = useQuery({
    queryKey: [...key(schoolId), "lobby", id],
    queryFn: async () => (await unwrap(api.GET("/v1/live-classes/{live}/lobby", { headers: scope(schoolId!), ...path(id) }))).data,
    enabled: usesApi("school") && !!schoolId && enabled,
    refetchInterval: 5_000,
    retry: retryUnlessRefused,
  });
  return { query, waiting: query.data?.waiting ?? [], removed: query.data?.removed ?? [] };
}

export function useLiveAttendance(id: ID, enabled: boolean) {
  const { schoolId } = useScope();
  const query = useQuery({
    queryKey: [...key(schoolId), "attendance", id],
    queryFn: async () => unwrap(api.GET("/v1/live-classes/{live}/attendance", { headers: scope(schoolId!), ...path(id) })),
    enabled: usesApi("school") && !!schoolId && enabled,
    // While the class runs, the open register keeps up with who comes and goes.
    refetchInterval: (q) => (q.state.data?.meta.final === false ? 10_000 : false),
    retry: retryUnlessRefused,
  });
  return { query, rows: query.data?.data ?? [], meta: query.data?.meta };
}

/** Everything a class's teacher and staff do to it; each refreshes the lists. */
export function useLiveActions() {
  const client = useQueryClient();
  const { schoolId, sessionId } = useScope();
  const headers = () => scope(schoolId!, sessionId);
  const refresh = () => client.invalidateQueries({ queryKey: key(schoolId) });
  const done = async <T>(call: Promise<T>) => {
    const out = await call;
    await refresh();
    return out;
  };
  return {
    refresh,
    schedule: (courseId: ID, input: LiveInput) => done(unwrap(api.POST("/v1/live-classes", { headers: headers(), body: { course_id: courseId, ...input } }))),
    /** Starts a class at once (its teacher only); answers with its id. */
    startNow: async (courseId: ID, input: Omit<LiveInput, "scheduled_at">) => (await done(unwrap(api.POST("/v1/live-classes", { headers: headers(), body: { course_id: courseId, start_now: true, ...input } })))).data.id,
    change: (id: ID, input: LiveInput) => done(unwrap(api.PATCH("/v1/live-classes/{live}", { headers: headers(), ...path(id), body: input }))),
    cancel: (id: ID) => done(unwrap(api.POST("/v1/live-classes/{live}/cancel", { headers: headers(), ...path(id) }))),
    start: (id: ID) => done(unwrap(api.POST("/v1/live-classes/{live}/start", { headers: headers(), ...path(id) }))),
    pause: (id: ID, minutes: number) => done(unwrap(api.POST("/v1/live-classes/{live}/pause", { headers: headers(), ...path(id), body: { minutes } }))),
    resume: (id: ID) => done(unwrap(api.POST("/v1/live-classes/{live}/resume", { headers: headers(), ...path(id) }))),
    /** The teacher adds minutes before the class ends by itself. */
    extend: async (id: ID, minutes: number) => {
      await unwrap(api.POST("/v1/live-classes/{live}/extend", { headers: headers(), ...path(id), body: { minutes } }));
      // The countdown moves at once; the server's own answer follows.
      client.setQueryData<{ data: LiveRow; meta: LiveMeta }>(
        [...key(schoolId), "one", id],
        (old) => old && { ...old, data: { ...old.data, extended_minutes: old.data.extended_minutes + minutes, planned_end: new Date(Date.parse(old.data.planned_end) + minutes * 60_000).toISOString() } },
      );
      void refresh();
    },
    /** `boardSaved`: this screen has saved the whiteboard; otherwise the server saves what it kept of it. */
    end: (id: ID, boardSaved = false) => done(unwrap(api.POST("/v1/live-classes/{live}/end", { headers: headers(), ...path(id), body: { board_saved: boardSaved } }))),
    continueLater: (id: ID, scheduledAt: string, minutes: number, boardSaved = false) =>
      done(unwrap(api.POST("/v1/live-classes/{live}/continue-later", { headers: headers(), ...path(id), body: { scheduled_at: scheduledAt, duration_minutes: minutes, board_saved: boardSaved } }))),
    controls: (id: ID, changes: { allow_video?: boolean; allow_unmute?: boolean }) => done(unwrap(api.PUT("/v1/live-classes/{live}/controls", { headers: headers(), ...path(id), body: changes }))),
    join: async (id: ID): Promise<JoinAnswer> => (await unwrap(api.POST("/v1/live-classes/{live}/join", { headers: headers(), ...path(id) }))).data,
    admit: (id: ID, userIds?: ID[]) => done(unwrap(api.POST("/v1/live-classes/{live}/admit", { headers: headers(), ...path(id), body: userIds ? { user_ids: userIds } : {} }))),
    deny: (id: ID, userIds?: ID[]) => done(unwrap(api.POST("/v1/live-classes/{live}/deny", { headers: headers(), ...path(id), body: userIds ? { user_ids: userIds } : {} }))),
    remove: (id: ID, user: ID) => done(unwrap(api.POST("/v1/live-classes/{live}/participants/{user}/remove", { headers: headers(), params: { path: { live: id, user } } }))),
    mute: (id: ID, user: ID) => unwrap(api.POST("/v1/live-classes/{live}/participants/{user}/mute", { headers: headers(), params: { path: { live: id, user } } })),
    /** Records a finished breakout round for the class report. */
    breakout: (id: ID, startedAt: string, groups: number) => unwrap(api.POST("/v1/live-classes/{live}/breakouts", { headers: headers(), ...path(id), body: { started_at: startedAt, group_count: groups } })),
    allowBack: (id: ID, user: ID) => done(unwrap(api.POST("/v1/live-classes/{live}/participants/{user}/allow-back", { headers: headers(), params: { path: { live: id, user } } }))),
  };
}

/** Where a portal's Live Classes page is. */
export function livePageFor(portal: string | undefined): string {
  return portal === "teacher" ? "/teacher/live" : portal === "student" ? "/student/live" : "/school/live-classes";
}
