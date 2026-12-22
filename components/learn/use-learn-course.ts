"use client";

import { useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useStore } from "@/lib/store";
import { useStudentData } from "@/lib/student";
import { teacherName, useCurrentUser, useMyTeacher, useScope } from "@/lib/session";
import { isLive } from "@/lib/publishing";
import { isAssessmentItem } from "@/lib/assessment-items";
import type { Announcement, Assessment, ContentItem, Course, CourseModule, ID, LiveSession, Recording } from "@/lib/types";
import { isUpcomingOrLive } from "@/lib/live-reports";
import { useNow } from "@/lib/use-now";
import { LIBRARY_SECTION_PREFIX, libraryKey, librarySectionsFor } from "@/lib/library";
import { isSessionClosed } from "@/lib/session-lock";
import { usesApi } from "@/lib/api/mode";
import { completeOnServer, toLearnItem, useApiLearnCourse } from "@/lib/api/learn";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { courseMaterialsFromApi, demoCourseMaterials, type ClassMaterialView } from "@/lib/sources/class-materials";

type SchoolData = ReturnType<typeof useStudentData>["d"];

/**
 * Everything the learning area needs for one course: its visible sections and
 * items in order, and the student's progress. Students see only what's shown
 * to them; the course's teacher and school staff get a read-only preview of
 * the same view (no completion tracking). In a closed academic session students
 * can still open everything, but nothing they do is recorded (spec section 6.5).
 */
export interface LearnCourse {
  course: Course;
  preview: boolean;
  /** The course's session has closed: progress is shown but no longer recorded. */
  closed: boolean;
  /** Read from the server: recordings and live classes aren't there yet; announcements are read by their own tab. */
  onServer: boolean;
  /** The student whose progress this view records; null for previews and closed sessions. */
  recorder: ID | null;
  /** Records an item as complete (only when there's a recorder). */
  complete: (itemId: ID) => Promise<void>;
  /** Videos with questions: they complete through the questions, never by hand (spec section 26.3). */
  interactive: ReadonlySet<ID>;
  /** The class library's materials in this course (spec section 25.3): on the server they open and complete through the library's own addresses. */
  library: ReadonlySet<ID>;
  student: { id: ID } | null;
  subject?: { name: string; color?: string };
  cls?: { name: string; level?: string };
  teacherName: string;
  sections: CourseModule[];
  /** How many of the sections are the teacher's own; the rest come from the Katon360 Classroom library. */
  ownSectionCount: number;
  itemsBySection: Map<string, ContentItem[]>;
  items: ContentItem[];
  /** Class materials with the course's subject for its class (spec section 25.4). They don't count in progress. */
  classMaterials: ClassMaterialView[];
  done: ReadonlySet<ID>;
  progress: { done: number; total: number; percent: number; next?: ContentItem };
  assessments: Assessment[];
  recordings: Recording[];
  announcements: Announcement[];
  liveSessions: LiveSession[];
  /** The demo's school data, for the grades tab. */
  d: SchoolData | null;
}

const NONE: ReadonlySet<ID> = new Set();

const progressOf = (items: ContentItem[], done: ReadonlySet<ID>) => {
  const count = items.filter((i) => done.has(i.id)).length;
  return { done: count, total: items.length, percent: items.length ? (count / items.length) * 100 : 0, next: items.find((i) => !done.has(i.id)) };
};

function useDemoLearnCourse(courseId: string): LearnCourse | null {
  const me = useCurrentUser();
  const s = useStudentData();
  const myTeacher = useMyTeacher();
  const modules = useStore((st) => st.modules);
  const contents = useStore((st) => st.contents);
  const libraryTopics = useStore((st) => st.libraryTopics);
  const libraryMaterials = useStore((st) => st.libraryMaterials);
  const classMaterials = useStore((st) => st.classMaterials);
  const sessions = useStore((st) => st.academicSessions);
  const { d } = s;
  const now = useNow();
  const isStudent = me?.portal === "student";

  return useMemo(() => {
    const course = isStudent ? s.courses.find((c) => c.id === courseId) : d.byId.course.get(courseId);
    const canPreview = !isStudent && !!course && (me?.portal === "teacher" ? course.teacherId === myTeacher?.id : !!me?.can("courses.view"));
    if (!course || (!isStudent && !canPreview)) return null;

    const own: CourseModule[] = modules.filter((m) => m.courseId === course.id && isLive(m)).sort((a, b) => a.order - b.order);
    const itemsBySection = new Map<string, ContentItem[]>(
      // An assignment, quiz or assessment shows once the assessment is out of draft, as on the server.
      own.map((m) => [m.id, contents.filter((c) => c.moduleId === m.id && isLive(c) && (!isAssessmentItem(c) || d.byId.assessment.get(c.refId!)?.status !== "draft")).sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt))]),
    );
    // The Katon360 Classroom library for this subject and level follows the teacher's sections (spec section 25.3).
    const library = librarySectionsFor(libraryKey(d.byId.subject.get(course.subjectId), d.byId.class.get(course.classId)), course.id, libraryTopics, libraryMaterials);
    library.itemsBySection.forEach((v, k) => itemsBySection.set(k, v));
    const sections = [...own, ...library.sections];
    const items = sections.flatMap((m) => itemsBySection.get(m.id)!);
    const done = isStudent ? s.done : NONE;
    const closed = isSessionClosed({ academicSessions: sessions }, course.sessionId);
    const recorder = isStudent && !closed ? (s.student?.id ?? null) : null;
    return {
      course,
      preview: !isStudent,
      closed,
      onServer: false,
      recorder,
      complete: async (itemId: ID) => {
        if (recorder) useStore.getState().completeContent(recorder, itemId);
      },
      // The demo's player finds a video's questions itself.
      interactive: NONE,
      library: new Set(library.sections.flatMap((m) => itemsBySection.get(m.id)!.map((i) => i.id))),
      student: s.student,
      subject: d.byId.subject.get(course.subjectId),
      cls: d.byId.class.get(course.classId),
      teacherName: teacherName(d.byId.teacher.get(course.teacherId)),
      sections,
      ownSectionCount: own.length,
      itemsBySection,
      items,
      classMaterials: demoCourseMaterials(classMaterials, d.byId.subject.get(course.subjectId), course.classId),
      done,
      progress: progressOf(items, done),
      assessments: s.assessments.filter((a) => a.courseId === course.id),
      recordings: (isStudent ? s.recordings : d.recordings).filter((r) => r.courseId === course.id),
      announcements: d.announcements.filter((a) => a.courseId === course.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      liveSessions: d.liveSessions.filter((l) => l.courseId === course.id && isUpcomingOrLive(l, now)).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
      d,
    };
  }, [courseId, isStudent, s, d, me, myTeacher, modules, contents, libraryTopics, libraryMaterials, classMaterials, sessions, now]);
}

function useApiLearnCourseView(courseId: string): LearnCourse | null {
  const me = useCurrentUser();
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const q = useApiLearnCourse(schoolId, sessionId, courseId);
  const data = q.data;
  const isStudent = me?.portal === "student";
  const libraryIds = useMemo(() => new Set((data?.library ?? []).flatMap((t) => t.items.map((i) => i.id))), [data]);
  const complete = useCallback(
    async (itemId: ID) => {
      if (schoolId) await completeOnServer(client, schoolId, sessionId, courseId, itemId, libraryIds.has(itemId));
    },
    [client, schoolId, sessionId, courseId, libraryIds],
  );

  return useMemo(() => {
    if (!data || !schoolId) return null;
    const course: Course = {
      id: data.id,
      schoolId,
      sessionId: data.session_id,
      subjectId: data.subject.id,
      classId: data.class.id,
      teacherId: data.teacher.id,
      title: data.title,
      description: "",
      sectionLabel: data.section_label,
    };
    const own: CourseModule[] = data.sections.map((s, order) => ({ id: s.id, courseId: data.id, title: s.title, description: s.description ?? "", order, published: true }));
    const itemsBySection = new Map(data.sections.map((s) => [s.id, s.items.map((i, order) => toLearnItem(data.id, i, order))]));
    // The class library follows the teacher's sections (spec section 25.3).
    const library: CourseModule[] = data.library.map((t, i) => ({ id: `${LIBRARY_SECTION_PREFIX}${t.id}`, courseId: data.id, title: t.title, description: t.description ?? "", order: 10_000 + i, published: true }));
    data.library.forEach((t, i) => itemsBySection.set(library[i]!.id, t.items.map((m, order) => ({ ...toLearnItem(data.id, m, order), moduleId: library[i]!.id }))));
    const sections = [...own, ...library];
    const items = sections.flatMap((m) => itemsBySection.get(m.id)!);
    const done: ReadonlySet<ID> = data.preview ? NONE : new Set(data.done);
    const myId = isStudent ? (me?.user.id ?? null) : null;
    const recorder = data.preview || data.closed ? null : myId;
    return {
      course,
      preview: data.preview,
      closed: data.closed,
      onServer: true,
      recorder,
      complete,
      interactive: new Set(data.sections.flatMap((s) => s.items.filter((i) => i.interactive).map((i) => i.id))),
      library: libraryIds,
      student: myId ? { id: myId } : null,
      subject: data.subject,
      cls: data.class,
      teacherName: data.teacher.name,
      sections,
      ownSectionCount: own.length,
      itemsBySection,
      items,
      classMaterials: courseMaterialsFromApi(data.class_materials),
      done,
      progress: progressOf(items, done),
      assessments: [],
      recordings: [],
      announcements: [],
      liveSessions: [],
      d: null,
    };
  }, [data, schoolId, isStudent, me, complete, libraryIds]);
}

export const useLearnCourse: (courseId: string) => LearnCourse | null = usesApi("school") ? useApiLearnCourseView : useDemoLearnCourse;

function useApiLearnCourseState(courseId: string): LoadState {
  const { schoolId, sessionId } = useScope();
  return loadState(true, useApiLearnCourse(schoolId, sessionId, courseId));
}

/** Whether the course is still loading or couldn't be read; the demo always has it. */
export const useLearnCourseState: (courseId: string) => LoadState = usesApi("school") ? useApiLearnCourseState : () => READY;
