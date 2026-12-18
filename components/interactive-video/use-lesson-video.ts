"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useDemoVideoBook, usePublishedInteractiveVideo, type VideoBook } from "@/components/interactive-video/interactive-video-player";
import { lessonVideoKey, toVideoAsset, toVideoAttempt, toVideoInteraction, toVideoProgress, toVideoSet, useApiLessonVideo, videoCalls, type ApiLessonVideo, type ApiVideoAttempt, type ApiVideoSet } from "@/lib/api/interactive-video";
import { ApiError } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { schoolKey, scope } from "@/lib/api/workspace";
import { parseVideoUrl } from "@/lib/interactive-video/engine";
import { isLibrarySection } from "@/lib/library";
import { useScope } from "@/lib/session";
import type { ContentItem, ID, VideoAsset, VideoInteraction, VideoInteractionSet } from "@/lib/types";

export interface LessonVideo {
  set: VideoInteractionSet;
  asset: VideoAsset;
  interactions: VideoInteraction[];
  /** Records the student's answers and progress; absent for previews. */
  book?: VideoBook;
}

/**
 * A video lesson's published questions (spec section 26.3), and where the
 * student's answers go. `pending` while the server is still being asked, so
 * the plain video never starts before the questions are known.
 */
export const useLessonVideo: (item: ContentItem, learnerId?: ID) => { video: LessonVideo | null; pending: boolean } = usesApi("school") ? useServerLessonVideo : useDemoLessonVideo;

function useDemoLessonVideo(item: ContentItem, learnerId?: ID) {
  const published = usePublishedInteractiveVideo(item.id);
  const book = useDemoVideoBook(published?.set.id ?? "", learnerId);
  return { video: published ? { ...published, book } : null, pending: false };
}

type Load = ApiLessonVideo;

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

function useServerLessonVideo(item: ContentItem, learnerId?: ID): { video: LessonVideo | null; pending: boolean } {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  // Class library materials have no questions, and only videos the player can drive can have them.
  const wanted = item.type === "video" && !!item.url && !!parseVideoUrl(item.url) && !isLibrarySection(item.moduleId);
  const q = useApiLessonVideo(schoolId, sessionId, item.id, wanted);
  const data = q.data;
  const published = data?.set ?? null;
  if (!wanted || !schoolId) return { video: null, pending: false };
  if (q.isPending) return { video: null, pending: true };
  if (!published) return { video: null, pending: false };

  const key = lessonVideoKey(schoolId, item.id);
  const headers = scope(schoolId, sessionId);
  const set = toVideoSet(schoolId, item.courseId, published);
  const interactions = published.interactions.map((i) => toVideoInteraction(published.id, i));
  const rawAttempts: ApiVideoAttempt[] = Array.isArray(data?.attempts) ? data.attempts : [];
  const attempts = rawAttempts.map((a) => toVideoAttempt(published.id, a));
  const skipped = published.interactions.filter((i) => i.state === "skipped").map((i) => i.id);
  const progress = data?.progress ? toVideoProgress(item.id, data.progress, skipped) : skipped.length ? { status: "in_progress" as const, lastPosition: 0, watchedRanges: [], completionPercent: 0, encountered: [], skipped } : null;

  const patch = (f: (d: Load) => Load) => client.setQueryData<Load | null>(key, (d) => (d ? f(d) : d));
  const patchQuestion = (id: ID, f: (i: ApiVideoSet["interactions"][number]) => ApiVideoSet["interactions"][number]) => patch((d) => (d.set ? { ...d, set: { ...d.set, interactions: d.set.interactions.map((i) => (i.id === id ? f(i) : i)) } } : d));
  // Finishing the video completes the lesson: the course page and the subject list show it.
  const lessonDone = () => void client.invalidateQueries({ queryKey: schoolKey(schoolId, "learn") });

  const book: VideoBook | undefined = learnerId
    ? {
        attempts,
        progress,
        review: [],
        submit: async (i, response, clientAttemptId, at) => {
          try {
            const r = await videoCalls.submit(headers, i.id, { option_ids: response.optionIds, text: response.text, client_attempt_id: clientAttemptId, video_seconds: at.videoSeconds, started_at: at.startedAt });
            // The answer, and the right one once the question is finished, show at once.
            patch((d) => ({ ...d, attempts: [...(Array.isArray(d.attempts) ? d.attempts : []).filter((a) => a.id !== r.attempt.id), r.attempt] }));
            patchQuestion(i.id, (x) => ({
              ...x,
              state: r.state,
              explanation: r.explanation ?? x.explanation,
              options: r.correct_option_ids ? x.options.map((o) => ({ ...o, is_correct: r.correct_option_ids!.includes(o.id) })) : x.options,
            }));
            // Progress and completion are worked out on the server; read them again in the background.
            void client.invalidateQueries({ queryKey: key, exact: true });
            lessonDone();
            const attempt = toVideoAttempt(published.id, r.attempt);
            return { ok: true, attempt, mine: [...attempts.filter((a) => a.interactionId === i.id && a.id !== attempt.id), attempt] };
          } catch (e) {
            // The same answer id can be sent again safely: the platform keeps one attempt.
            const lost = !(e instanceof ApiError) || e.status === 0;
            return { ok: false, error: lost ? "Your answer didn't reach the platform. Check your connection and send it again." : message(e, "Your answer wasn't saved."), retryable: lost || (e as ApiError).status >= 500 };
          }
        },
        skip: async (i) => {
          try {
            await videoCalls.skip(headers, i.id);
            patchQuestion(i.id, (x) => ({ ...x, state: "skipped" }));
            return null;
          } catch (e) {
            return message(e, "That question couldn't be skipped. Try again.");
          }
        },
        shown: (i) => void videoCalls.shown(headers, i.id).catch(() => {}),
        save: (sample) =>
          void videoCalls
            .progress(headers, published.id, sample)
            .then((p) => {
              const was = data?.progress?.status;
              patch((d) => ({ ...d, progress: p }));
              if (p.status === "completed" && was !== "completed") lessonDone();
            })
            .catch(() => {}),
      }
    : undefined;

  return { video: { set, asset: toVideoAsset(schoolId, published.video), interactions, book }, pending: false };
}
