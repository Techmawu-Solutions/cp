"use client";

import { useApiOutcomes, useApiTeacherOutcomes } from "@/lib/api/courses";
import { usesApi } from "@/lib/api/mode";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { outcomeCoverage, type OutcomeStatus, type TeacherCoverage } from "@/lib/outcomes";
import { useCurrentUser, useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { Course, ID } from "@/lib/types";

/** One lesson in a teacher's list: whether its outcomes and indicators are written, never what they say. */
export interface LessonLine {
  id: ID;
  courseId: ID;
  courseTitle: string;
  sectionTitle: string;
  title: string;
  status: OutcomeStatus;
  outcomes: number;
  indicators: number;
  updatedAt?: string;
}

/** The Learning Outcomes report (spec section 25.2). */
export interface OutcomesSource {
  state: LoadState;
  teachers: TeacherCoverage[];
  courses: number;
  /** The picked teacher's lessons, in course order. */
  lessons: LessonLine[];
  lessonsState: LoadState;
}

/** `courses` is what the demo counts; the server counts the school's session itself. */
export const useOutcomesSource: (courses: Course[], picked: ID | null) => OutcomesSource = usesApi("school") ? useApiOutcomesSource : useDemoOutcomesSource;

function useDemoOutcomesSource(courses: Course[], picked: ID | null): OutcomesSource {
  const teachers = useStore((s) => s.teachers);
  const contents = useStore((s) => s.contents);
  const modules = useStore((s) => s.modules);
  const { teachers: rows, lessons } = outcomeCoverage({ teachers, contents }, courses);
  const sectionTitle = (id: ID) => modules.find((m) => m.id === id)?.title ?? "";
  return {
    state: READY,
    teachers: rows,
    courses: courses.length,
    lessons: lessons
      .filter((l) => l.course.teacherId === picked)
      .sort((a, b) => a.course.title.localeCompare(b.course.title) || a.item.order - b.item.order)
      .map((l) => ({
        id: l.item.id,
        courseId: l.course.id,
        courseTitle: l.course.title,
        sectionTitle: sectionTitle(l.item.moduleId),
        title: l.item.title,
        status: l.status,
        outcomes: l.item.learningOutcomes?.length ?? 0,
        indicators: l.item.learningIndicators?.length ?? 0,
        updatedAt: l.item.outcomesUpdatedAt,
      })),
    lessonsState: READY,
  };
}

/** The same rule as outcomeStatus, from the counts the server sends. */
const statusOf = (outcomes: number, indicators: number): OutcomeStatus => (outcomes && indicators ? "complete" : outcomes || indicators ? "partial" : "missing");

function useApiOutcomesSource(_courses: Course[], picked: ID | null): OutcomesSource {
  const { schoolId, sessionId } = useScope();
  const me = useCurrentUser();
  // The report names teachers, so it needs teachers.view as well.
  const canView = !!me?.can("teachers.view");
  const all = useApiOutcomes(schoolId, sessionId, canView);
  const one = useApiTeacherOutcomes(schoolId, sessionId, picked);
  const teachers: TeacherCoverage[] = (all.data ?? []).map((r) => ({
    teacherId: r.teacher.id,
    schoolId: schoolId!,
    name: r.teacher.name,
    courses: r.courses,
    lessons: r.lessons,
    complete: r.complete,
    partial: r.partial,
    missing: r.missing,
    percent: r.lessons ? Math.round((r.complete / r.lessons) * 100) : 0,
    lastUpdated: r.last_updated_at ?? undefined,
  }));
  return {
    state: loadState(!!sessionId && canView, all),
    teachers,
    courses: teachers.reduce((n, t) => n + t.courses, 0),
    lessons: (one.data ?? []).map((l) => ({
      id: l.lesson.id,
      courseId: l.course.id,
      courseTitle: l.course.title,
      sectionTitle: l.section_title,
      title: l.lesson.title,
      status: statusOf(l.outcomes, l.indicators),
      outcomes: l.outcomes,
      indicators: l.indicators,
      updatedAt: l.updated_at ?? undefined,
    })),
    lessonsState: loadState(!!picked, one),
  };
}
