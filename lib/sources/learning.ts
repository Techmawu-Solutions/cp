"use client";

import { useApiLearnCourses, useApiLearnWaiting } from "@/lib/api/learn";
import { usesApi } from "@/lib/api/mode";
import { useStudentClass } from "@/lib/api/remaining";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { teacherName, useScope } from "@/lib/session";
import { useStudentData } from "@/lib/student";
import type { ID } from "@/lib/types";

/** One of the signed-in student's subjects, with how far they've got (spec section 25). */
export interface LearnRow {
  id: ID;
  subjectName: string;
  subjectColor: string;
  subjectThumbnail?: string;
  teacherName: string;
  progress: { done: number; total: number; percent: number; next?: { id: ID; title: string } };
}

/** A subject the student is registered for that has no teacher yet, so no course to open. */
export interface WaitingRow {
  key: string;
  subjectName: string;
  subjectColor: string;
  subjectThumbnail?: string;
  className: string;
}

export interface LearningSource {
  state: LoadState;
  rows: LearnRow[];
  /** Registered subjects still waiting for a teacher (a paid vacation student before matching, spec section 49.1.4). */
  waiting: WaitingRow[];
  /** Everything completed across the subjects, as a percentage of everything there is. */
  overall: number;
}

const percent = (done: number, total: number) => (total ? (done / total) * 100 : 0);

function useDemoLearningSource(): LearningSource {
  const s = useStudentData();
  const { d } = s;
  return {
    state: READY,
    rows: s.courses.map((c) => {
      const subject = d.byId.subject.get(c.subjectId);
      return { id: c.id, subjectName: subject?.name ?? "", subjectColor: subject?.color ?? "", subjectThumbnail: subject?.thumbnailUrl, teacherName: teacherName(d.byId.teacher.get(c.teacherId)), progress: s.progressOf(c.id) };
    }),
    waiting: [],
    overall: s.overall,
  };
}

function useApiLearningSource(): LearningSource {
  const { schoolId, sessionId } = useScope();
  const q = useApiLearnCourses(schoolId, sessionId);
  const w = useApiLearnWaiting(schoolId, sessionId);
  const waiting: WaitingRow[] = (w.data ?? []).map((x) => ({
    key: `${x.class.id}:${x.subject.id}`,
    subjectName: x.subject.name,
    subjectColor: x.subject.color,
    subjectThumbnail: x.subject.thumbnail_url ?? undefined,
    className: x.class.name,
  }));
  const rows: LearnRow[] = (q.data ?? []).map((c) => ({
    id: c.id,
    subjectName: c.subject.name,
    subjectColor: c.subject.color,
    subjectThumbnail: c.subject.thumbnail_url ?? undefined,
    teacherName: c.teacher.name,
    progress: { done: c.progress.done, total: c.progress.total, percent: percent(c.progress.done, c.progress.total), next: c.progress.next ?? undefined },
  }));
  const done = rows.reduce((a, r) => a + r.progress.done, 0);
  const total = rows.reduce((a, r) => a + r.progress.total, 0);
  return { state: loadState(true, q), rows, waiting, overall: percent(done, total) };
}

export const useLearningSource: () => LearningSource = usesApi("school") ? useApiLearningSource : useDemoLearningSource;

/** The student's own class this session, for the top of My Subjects. */
export interface MyClass {
  name: string;
  programme?: string;
  classTeacher?: string;
  students: number;
}

function useDemoMyClass(): MyClass | null {
  const { d, classId } = useStudentData();
  const cls = d.byId.class.get(classId ?? "");
  if (!cls) return null;
  const teacher = d.byId.teacher.get(cls.classTeacherId ?? "");
  return { name: cls.name, programme: d.byId.programme.get(cls.programmeId)?.name, classTeacher: teacher && teacherName(teacher), students: d.placements.filter((p) => p.classId === cls.id).length };
}

function useApiMyClass(): MyClass | null {
  const { schoolId, sessionId } = useScope();
  const cls = useStudentClass(schoolId, sessionId).data?.class;
  return cls ? { name: cls.name, programme: cls.programme ?? undefined, classTeacher: cls.class_teacher ?? undefined, students: cls.students } : null;
}

export const useMyClass: () => MyClass | null = usesApi("school") ? useApiMyClass : useDemoMyClass;
