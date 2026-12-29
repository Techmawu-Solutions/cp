"use client";

import { useEffect, useMemo } from "react";
import { endOverdueLiveClasses } from "@/lib/actions";
import { useStore } from "@/lib/store";
import { teacherName, useCurrentUser, useMyStudent, useMyTeacher, useTenant, type Workspace } from "@/lib/session";
import { API_MODE } from "@/lib/api/mode";
import { useLiveRunning, useLiveRunningElsewhere, useLiveRunningEverywhere, type LiveRow } from "@/lib/api/live";
import { vacationLabel } from "@/lib/vacation";
import type { ID } from "@/lib/types";

/** A class running now, as the indicators show it. */
export interface RunningClass {
  id: ID;
  courseId: ID;
  title: string;
  subject: string;
  teacher: string;
  /** Set when it runs in the student's other workspace (spec section 49.1.1): joining switches to it. */
  elsewhere?: { id: ID; name: string };
}

export interface LiveNow {
  sessions: RunningClass[];
  /** By course, in the workspace on screen. */
  byCourse: Map<ID, RunningClass>;
  /** Shown in the menu: those in the workspace on screen, or in every school for the Super Administrator. */
  count: number;
}

const liveNow = (here: RunningClass[], elsewhere: RunningClass[] = [], count = here.length): LiveNow => ({ sessions: [...here, ...elsewhere], count, byCourse: new Map(here.map((l) => [l.courseId, l])) });

const running = (rows: LiveRow[] | undefined, elsewhere?: RunningClass["elsewhere"]) =>
  (rows ?? []).filter((l) => l.status === "live").map((l): RunningClass => ({ id: l.id, courseId: l.course.id, title: l.title, subject: l.subject, teacher: l.teacher, ...(elsewhere ? { elsewhere } : {}) }));

const NONE: Workspace[] = [];

/**
 * Live classes in progress right now that the signed-in user can join or
 * oversee: a student's enrolled subjects, a teacher's own classes, every class
 * in the school for its administrators, and every school for the Super Admin.
 * Drives the "Live" indicators in the side menu, on the student's dashboard
 * and on subject cards (spec section 30.2).
 */
export const useLiveNow: () => LiveNow = API_MODE ? useApiLiveNow : useDemoLiveNow;

/** The server decides which classes someone sees. Parents have none, and platform-wide pages are closed to country administrators. */
function useApiLiveNow(): LiveNow {
  const me = useCurrentUser();
  const { schoolId, workspaces } = useTenant();
  const here = useLiveRunning(!!me && me.portal !== "parent").data;
  // A student starts in their own school, so a class in Vacation Classes must show there too.
  const others = useMemo(() => (me?.portal === "student" ? workspaces.filter((w) => w.id !== schoolId) : NONE), [me?.portal, workspaces, schoolId]);
  const elsewhere = useLiveRunningElsewhere(others.map((w) => w.id));
  const everywhere = useLiveRunningEverywhere(me?.portal === "super-admin" && !me.countryScope && !schoolId && me.can("live_classes.view"));
  const total = schoolId ? undefined : everywhere.data;
  return useMemo(() => {
    const away = others.flatMap((w, i) => running(elsewhere[i], { id: w.id, name: w.kind === "vacation" ? vacationLabel(w) : w.name }));
    return liveNow(running(here), away, total);
  }, [here, others, elsewhere, total]);
}

function useDemoLiveNow(): LiveNow {
  const me = useCurrentUser();
  const { schoolId } = useTenant();
  const student = useMyStudent();
  const teacher = useMyTeacher();
  const liveSessions = useStore((s) => s.liveSessions);
  const enrollments = useStore((s) => s.enrollments);
  const subjects = useStore((s) => s.subjects);
  const teachers = useStore((s) => s.teachers);
  const portal = me?.portal;

  return useMemo(() => {
    const live = liveSessions.filter((l) => l.status === "live");
    let sessions: typeof live = [];
    if (portal === "super-admin") sessions = schoolId ? live.filter((l) => l.schoolId === schoolId) : live;
    else if (portal === "school") sessions = live.filter((l) => l.schoolId === schoolId);
    else if (portal === "teacher") sessions = live.filter((l) => l.teacherId === teacher?.id);
    else if (portal === "student" && student) {
      const mine = new Set(enrollments.filter((e) => e.studentId === student.id).map((e) => `${e.classId}|${e.subjectId}`));
      sessions = live.filter((l) => mine.has(`${l.classId}|${l.subjectId}`));
    }
    return liveNow(
      sessions.map((l) => ({
        id: l.id,
        courseId: l.courseId,
        title: l.title,
        subject: subjects.find((x) => x.id === l.subjectId)?.name ?? "",
        teacher: teacherName(teachers.find((x) => x.id === l.teacherId)),
      })),
    );
  }, [liveSessions, enrollments, subjects, teachers, portal, schoolId, student, teacher]);
}

/**
 * Ends live classes whose time is up (spec section 33.1), checking every 30 seconds
 * while the app is open — the prototype's stand-in for a server job.
 */
export function useLiveAutoEnd(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const run = () => endOverdueLiveClasses();
    run();
    const t = setInterval(run, 30_000);
    return () => clearInterval(t);
  }, [enabled]);
}
