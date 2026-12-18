"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, unwrap } from "@/lib/api/client";
import { showCompleted } from "@/lib/api/learn";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { useRecordSessionOpen } from "@/components/academic/session-banner";
import { studentUsername } from "@/components/common/student-name";
import { useSchoolData } from "@/lib/queries";
import { packageResult, saveScormAttempt } from "@/lib/scorm/attempts";
import { preparePackage, scormBase } from "@/lib/scorm/package";
import type { RuntimeSummary } from "@/lib/scorm/runtime";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useCurrentUser, useMyStudent, useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { ContentItem, ScormPackageInfo, Student } from "@/lib/types";

/** One launchable lesson. `id` is the manifest's identifier, which SCORM 2004 navigation names. */
export type ScormLesson = ScormPackageInfo["scos"][number];

/** A learner's saved data for one lesson. */
export interface ScormSaved {
  scoId: string;
  cmi: Record<string, string>;
  completion: RuntimeSummary["completion"];
  success: RuntimeSummary["success"];
  scorePercent?: number;
  totalSeconds: number;
}

/**
 * What the SCORM player needs (cp spec section 26.2). `base` is where the
 * package's files load from, on this origin. A student in an open session plays
 * in "normal" mode and every commit is saved; "review" (a closed session) and
 * "browse" (staff) record nothing.
 */
export interface ScormPlayerSource {
  state: "loading" | "ready" | "preparing" | "refused" | "missing" | "unsupported" | "error";
  version: "1.2" | "2004";
  versionLabel: string;
  scos: ScormLesson[];
  base: string;
  mode: "normal" | "review" | "browse";
  learner: { id: string; name: string };
  attempts: ScormSaved[];
  save: (scoId: string, cmi: Record<string, string>, summary: RuntimeSummary, finished: boolean) => void;
}

/** One student's row in Learner results. */
export interface ScormResultRow {
  id: string;
  name: string;
  sortName: string;
  username: string;
  student?: Student;
  status: string;
  scorePercent?: number;
  totalSeconds: number;
  lastActivity?: string;
  completedAt?: string;
}

export const useScormPlayer: (item: ContentItem) => ScormPlayerSource = usesApi("school") ? useApiPlayer : useDemoPlayer;
export const useScormResults: (item: ContentItem) => { state: LoadState; rows: ScormResultRow[] } = usesApi("school") ? useApiResults : useDemoResults;

const lastFirst = (name: string) => {
  const parts = name.split(" ");
  return parts.length > 1 ? `${parts.slice(-1)[0]}, ${parts.slice(0, -1).join(" ")}` : name;
};

// ------------------------------------------------------------------ the demo

function useDemoPlayer(item: ContentItem): ScormPlayerSource {
  const pkg = item.scorm!;
  const me = useCurrentUser();
  const student = useMyStudent();
  const attempts = useStore((s) => s.scormAttempts);
  const isLearner = me?.portal === "student" && !!student;
  const courseSessionId = useStore((s) => s.courses.find((c) => c.id === item.courseId)?.sessionId);
  const sessionOpen = useRecordSessionOpen(courseSessionId);
  const records = isLearner && sessionOpen;
  const [ready, setReady] = useState<ScormPlayerSource["state"]>("loading");

  // The demo keeps packages in this browser and serves them through a service worker.
  useEffect(() => {
    let live = true;
    preparePackage(item.id, pkg.scos[0]!.href, item.url)
      .then((r) => live && setReady(r))
      .catch(() => live && setReady("error"));
    return () => {
      live = false;
    };
  }, [item.id, item.url, pkg.scos]);

  return {
    state: ready,
    version: pkg.version,
    versionLabel: pkg.versionLabel,
    scos: pkg.scos,
    base: scormBase(item.id),
    mode: records ? "normal" : isLearner ? "review" : "browse",
    learner: { id: me?.user.username ?? me?.user.id ?? "", name: lastFirst(me?.user.name ?? "") },
    attempts: attempts
      .filter((a) => a.contentId === item.id && a.studentId === student?.id)
      .map((a) => ({ scoId: a.scoId, cmi: a.cmi, completion: a.completion, success: a.success, scorePercent: a.scorePercent, totalSeconds: a.totalSeconds })),
    save: (scoId, cmi, summary, finished) => {
      if (!records || !student || !me) return;
      saveScormAttempt(item, { studentId: student.id, userId: me.user.id, schoolId: student.schoolId, scoId, cmi, summary, finished });
    },
  };
}

function useDemoResults(item: ContentItem): { state: LoadState; rows: ScormResultRow[] } {
  const d = useSchoolData();
  const attempts = useStore((s) => s.scormAttempts);
  const users = useStore((s) => s.users);
  const course = d.byId.course.get(item.courseId);
  const roster = d.students.filter((s) => d.enrollments.some((e) => e.studentId === s.id && e.classId === course?.classId && e.subjectId === course?.subjectId));
  return {
    state: READY,
    rows: roster.map((s) => {
      const r = packageResult(item, attempts.filter((a) => a.contentId === item.id && a.studentId === s.id));
      return {
        id: s.id,
        name: `${s.firstName} ${s.lastName}`,
        sortName: `${s.lastName} ${s.firstName}`,
        username: studentUsername({ users, students: [] }, s) ?? "",
        student: s,
        ...r,
      };
    }),
  };
}

// ------------------------------------------------------------------ the server

function useApiPlayer(item: ContentItem): ScormPlayerSource {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const key = schoolKey(schoolId, "scorm", item.id);
  const q = useQuery({
    queryKey: key,
    queryFn: async () => (await unwrap(api.GET("/v1/learn/items/{item}/scorm", { params: { path: { item: item.id } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: !!schoolId,
    // Asked once per opening: a new address would reload the lesson. Polled only while the package is unpacked.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchInterval: (query) => (query.state.data?.state === "preparing" ? 3000 : false),
    retry: retryUnlessRefused,
  });
  // Commits go one after another, so a later one never lands first.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const warned = useRef(false);
  const data = q.data;
  // The same lessons from one render to the next, or the player would start the lesson again.
  const scos = useMemo<ScormLesson[]>(
    () =>
      (data?.scos ?? []).map((s) => ({
        id: s.identifier,
        title: s.title,
        href: s.href,
        isAsset: s.is_asset,
        masteryScore: s.mastery_score ?? undefined,
        scaledPassingScore: s.scaled_passing_score ?? undefined,
        completionThreshold: s.completion_threshold ?? undefined,
        launchData: s.launch_data ?? undefined,
      })),
    [data?.scos],
  );

  return {
    state: q.error ? "error" : !data ? "loading" : data.state,
    version: data?.version ?? item.scorm?.version ?? "1.2",
    versionLabel: data?.version_label ?? item.scorm?.versionLabel ?? "SCORM",
    scos,
    base: data?.base ?? "",
    mode: data?.mode ?? "browse",
    learner: data?.learner ?? { id: "", name: "" },
    attempts: (data?.attempts ?? []).map((a) => ({
      scoId: data!.scos.find((s) => s.id === a.sco_id)?.identifier ?? a.sco_id,
      cmi: a.cmi,
      completion: a.completion,
      success: a.success,
      scorePercent: a.score_percent ?? undefined,
      totalSeconds: a.total_seconds,
    })),
    save: (scoId, cmi, _summary, finished) => {
      const sco = data?.scos.find((s) => s.identifier === scoId);
      if (!data || data.mode !== "normal" || !sco || !schoolId) return;
      const body = { cmi, finished };
      // A commit as the page closes must still arrive; browsers carry such a request only when it's small.
      const keepalive = JSON.stringify(body).length < 60_000;
      queue.current = queue.current.then(async () => {
        try {
          const r = await unwrap(api.PUT("/v1/learn/items/{item}/scorm/{scormSco}", { params: { path: { item: item.id, scormSco: sco.id } }, headers: scope(schoolId, sessionId), body, keepalive }));
          client.setQueryData<NonNullable<typeof data>>(key, (d) => d && { ...d, attempts: [...d.attempts.filter((a) => a.sco_id !== sco.id), r.data] });
          if (r.item_completed) showCompleted(client, schoolId, sessionId, item.courseId, item.id);
        } catch {
          if (warned.current) return;
          warned.current = true;
          toast.error("Your progress in this lesson couldn't be saved. Check your connection, then reload the lesson.");
        }
      });
    },
  };
}

function useApiResults(item: ContentItem): { state: LoadState; rows: ScormResultRow[] } {
  const { schoolId, sessionId } = useScope();
  const q = useQuery({
    queryKey: schoolKey(schoolId, "scorm-results", item.id),
    queryFn: async () => (await unwrap(api.GET("/v1/content-items/{item}/scorm/results", { params: { path: { item: item.id } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: !!schoolId,
    retry: retryUnlessRefused,
  });
  return {
    state: loadState(true, q),
    rows: (q.data ?? []).map((r) => {
      const parts = r.student.name.split(" ");
      return {
        id: r.student.id,
        name: r.student.name,
        sortName: `${parts.slice(-1)[0]} ${parts.slice(0, -1).join(" ")}`,
        username: r.student.username,
        status: r.status,
        scorePercent: r.score_percent ?? undefined,
        totalSeconds: r.total_seconds,
        lastActivity: r.last_activity ?? undefined,
        completedAt: r.completed_at ?? undefined,
      };
    }),
  };
}
