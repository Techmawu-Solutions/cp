"use client";

import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { ID, InteractionDisplay, InteractionSetStatus, VideoAsset, VideoInteraction, VideoInteractionAttempt, VideoInteractionSet, VideoInteractionType, VideoProgress, VideoProvider } from "@/lib/types";

/**
 * Interactive video on the server (cp spec section 26.3): the player's one
 * load, answers, progress, the teacher's draft and the Results card. The
 * server scores every answer; these only send them and show what comes back.
 */

export type ApiVideoSet = components["schemas"]["InteractionSetResource"];
export type ApiVideoInteraction = components["schemas"]["InteractionResource"];
export type ApiVideoAttempt = components["schemas"]["AttemptResource"];
export type ApiVideoProgress = components["schemas"]["ProgressResource"];

/** The player's load; `null` when the video has no questions at all. */
export interface ApiLessonVideo {
  set: ApiVideoSet | null;
  /** Staff only: the draft being edited. */
  draft: ApiVideoSet | null;
  progress: ApiVideoProgress | null;
  attempts: ApiVideoAttempt[];
}

/** What an answer gets back. Typed here: the API document can't read it (201 or 200). */
export interface ApiAttemptOutcome {
  attempt: ApiVideoAttempt;
  state: string;
  attempts_left: number | null;
  explanation: string | null;
  correct_option_ids: ID[] | null;
  replayed: boolean;
}

export const toVideoAsset = (schoolId: ID, v: ApiVideoSet["video"]): VideoAsset => ({
  id: v.id,
  schoolId,
  title: v.title,
  provider: v.provider as VideoProvider,
  url: v.url ?? "",
  providerRef: v.provider_ref ?? undefined,
  durationSeconds: v.duration_seconds,
  createdAt: "",
});

export const toVideoInteraction = (setId: ID, i: ApiVideoInteraction): VideoInteraction => ({
  id: i.id,
  setId,
  type: i.type as VideoInteractionType,
  timestamp: i.timestamp,
  order: i.position,
  title: i.title ?? undefined,
  question: i.question,
  description: i.description ?? undefined,
  options: i.options.map((o) => ({ id: o.id, text: o.text, correct: o.is_correct === true, feedback: o.feedback ?? undefined })),
  modelAnswer: i.model_answer ?? undefined,
  explanation: i.explanation ?? undefined,
  points: i.points,
  required: i.required,
  allowRetry: i.allow_retry,
  maxAttempts: i.max_attempts,
  showFeedback: i.show_feedback,
  pauseVideo: i.pause_video,
  resumeAfterSubmit: i.resume_after_submit,
  displayPosition: i.display_position as InteractionDisplay,
  source: i.source === "ai" ? "ai" : "teacher",
  concept: i.concept ?? undefined,
});

export const toVideoSet = (schoolId: ID, courseId: ID, s: ApiVideoSet): VideoInteractionSet => ({
  id: s.id,
  schoolId,
  courseId,
  contentId: s.lesson_id,
  videoId: s.video.id,
  version: s.version,
  status: s.status as InteractionSetStatus,
  preventSkipping: s.prevent_skipping,
  completionPercent: s.completion_percent,
  createdAt: "",
  updatedAt: "",
});

export const toVideoAttempt = (setId: ID, a: ApiVideoAttempt): VideoInteractionAttempt => ({
  id: a.id,
  schoolId: "",
  setId,
  interactionId: a.interaction_id,
  studentId: a.student_id,
  attemptNumber: a.attempt_number,
  clientAttemptId: a.client_attempt_id,
  response: a.text != null ? { text: a.text } : { optionIds: (a.option_ids ?? []) as ID[] },
  correct: a.is_correct,
  pointsEarned: a.points_earned,
  pointsPossible: a.points_possible,
  review: a.review_status as VideoInteractionAttempt["review"],
  reviewFeedback: a.review_feedback ?? undefined,
  submittedAt: a.submitted_at,
});

export const toVideoProgress = (contentId: ID, p: ApiVideoProgress, skipped: ID[] = []): VideoProgress => ({
  id: `${p.set_id}:${p.student_id}`,
  schoolId: "",
  setId: p.set_id,
  contentId,
  studentId: p.student_id,
  startedAt: "",
  lastPosition: p.last_position,
  furthestPosition: p.furthest_position,
  watchSeconds: p.watch_seconds,
  watchedRanges: p.watched_ranges as [number, number][],
  completionPercent: p.completion_percent,
  encountered: [],
  skipped,
  status: p.status === "completed" ? "completed" : "in_progress",
  completedAt: p.completed_at ?? undefined,
  lastActivityAt: p.last_activity_at,
});

/** One question as the draft save sends it; the server gives saved questions new ids. */
export const toInteractionBody = (i: VideoInteraction) => ({
  type: i.type,
  timestamp: i.timestamp,
  position: i.order,
  title: i.title || null,
  question: i.question,
  description: i.description || null,
  explanation: i.explanation || null,
  model_answer: i.modelAnswer || null,
  points: i.points,
  required: i.required,
  allow_retry: i.allowRetry,
  max_attempts: i.maxAttempts,
  show_feedback: i.showFeedback,
  pause_video: i.pauseVideo,
  resume_after_submit: i.resumeAfterSubmit,
  display_position: i.displayPosition,
  concept: i.concept || null,
  source: i.source,
  options: i.type === "short_answer" ? [] : i.options.map((o) => ({ text: o.text, is_correct: i.type === "poll" ? false : o.correct, feedback: o.feedback || null })),
});

const on = (schoolId: ID | null, sessionId: ID | null) => usesApi("school") && !!schoolId && !!sessionId;
export const lessonVideoKey = (schoolId: ID | null, lessonId: ID, ...rest: (string | null)[]) => schoolKey(schoolId, "lesson-video", lessonId, ...rest);

/** The player's one load: published questions, and a student's own answers and progress; staff also get the draft. */
export function useApiLessonVideo(schoolId: ID | null, sessionId: ID | null, lessonId: ID, wanted: boolean) {
  return useQuery({
    queryKey: lessonVideoKey(schoolId, lessonId),
    queryFn: async () => ((await unwrap(api.GET("/v1/lessons/{lesson}/interactive-video", { params: { path: { lesson: lessonId } }, headers: scope(schoolId!, sessionId) }))) as { data: ApiLessonVideo | null }).data,
    enabled: on(schoolId, sessionId) && wanted,
    retry: retryUnlessRefused,
  });
}

/** One version's results for the course's staff, with everything the Results card works out its numbers from. */
export function useApiVideoResults(schoolId: ID | null, sessionId: ID | null, lessonId: ID, version: ID | null, wanted = true) {
  return useQuery({
    queryKey: lessonVideoKey(schoolId, lessonId, "results", version),
    queryFn: async () => (await unwrap(api.GET("/v1/lessons/{lesson}/interactive-video/results", { params: { path: { lesson: lessonId }, query: version ? { version } : {} }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId) && wanted,
    retry: retryUnlessRefused,
  });
}

/** Everything about this lesson's questions loads again: the player, the editor and Results. */
export const refreshLessonVideo = (client: QueryClient, schoolId: ID, lessonId: ID) => client.invalidateQueries({ queryKey: lessonVideoKey(schoolId, lessonId) });

type Headers = Record<string, string>;

export const videoCalls = {
  async submit(headers: Headers, interactionId: ID, body: { option_ids?: ID[]; text?: string; client_attempt_id: string; video_seconds?: number; started_at?: string }): Promise<ApiAttemptOutcome> {
    const r = await unwrap(api.POST("/v1/video-interactions/{interaction}/attempts", { params: { path: { interaction: interactionId } }, body, headers }));
    return (r as unknown as { data: ApiAttemptOutcome }).data;
  },
  async skip(headers: Headers, interactionId: ID): Promise<void> {
    await unwrap(api.POST("/v1/video-interactions/{interaction}/skip", { params: { path: { interaction: interactionId } }, headers }));
  },
  async shown(headers: Headers, interactionId: ID): Promise<void> {
    await unwrap(api.POST("/v1/video-interactions/{interaction}/shown", { params: { path: { interaction: interactionId } }, headers }));
  },
  async progress(headers: Headers, setId: ID, sample: { position: number; ranges: [number, number][]; watchSeconds: number }): Promise<ApiVideoProgress> {
    // A sample covers at most one save's worth of playback, so it stays inside the server's limits.
    const body = { position: sample.position, ranges: sample.ranges.slice(-50), watch_seconds: Math.min(3600, sample.watchSeconds) };
    return (await unwrap(api.POST("/v1/interaction-sets/{set}/progress", { params: { path: { set: setId } }, body, headers }))).data as ApiVideoProgress;
  },
  async openDraft(headers: Headers, lessonId: ID, durationSeconds?: number): Promise<ApiVideoSet> {
    const r = await unwrap(api.POST("/v1/lessons/{lesson}/interactive-video/draft", { params: { path: { lesson: lessonId } }, body: durationSeconds && durationSeconds > 0 ? { duration_seconds: durationSeconds } : {}, headers }));
    return (r as unknown as { data: ApiVideoSet }).data;
  },
  async saveDraft(headers: Headers, setId: ID, settings: { preventSkipping: boolean; completionPercent: number }, list: VideoInteraction[]): Promise<ApiVideoSet> {
    const body = { prevent_skipping: settings.preventSkipping, completion_percent: settings.completionPercent, interactions: list.map(toInteractionBody) };
    return (await unwrap(api.PUT("/v1/interaction-sets/{set}", { params: { path: { set: setId } }, body: body as never, headers }))).data;
  },
  async publish(headers: Headers, setId: ID): Promise<ApiVideoSet> {
    return (await unwrap(api.POST("/v1/interaction-sets/{set}/publish", { params: { path: { set: setId } }, headers }))).data;
  },
  async withdraw(headers: Headers, setId: ID): Promise<void> {
    await unwrap(api.POST("/v1/interaction-sets/{set}/withdraw", { params: { path: { set: setId } }, headers }));
  },
  async discard(headers: Headers, setId: ID): Promise<void> {
    await unwrap(api.DELETE("/v1/interaction-sets/{set}", { params: { path: { set: setId } }, headers }));
  },
  async review(headers: Headers, attemptId: ID, points: number, feedback?: string): Promise<ApiVideoAttempt> {
    return (await unwrap(api.POST("/v1/video-attempts/{attempt}/review", { params: { path: { attempt: attemptId } }, body: { points, feedback: feedback?.trim() || null }, headers }))).data;
  },
};
