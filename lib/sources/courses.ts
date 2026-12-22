"use client";

import { toCourse, useApiCourse, useApiCourses, type ApiCourse } from "@/lib/api/courses";
import { usesApi } from "@/lib/api/mode";
import { isLesson } from "@/lib/outcomes";
import { isLive } from "@/lib/publishing";
import { useSchoolData } from "@/lib/queries";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { teacherName, useMyTeacher, useScope } from "@/lib/session";
import type { Course, ID } from "@/lib/types";

export interface CourseRow extends Course {
  subjectName: string;
  subjectColor: string;
  subjectThumbnail?: string;
  className: string;
  classThumbnail?: string;
  classLevel: string;
  teacherName: string;
  students: number;
  sections: number;
  items: number;
  publishedItems: number;
  /** Not on the server yet. */
  assessments: number | null;
}

/** The session's courses (spec sections 25 and 29). `mine`: only the ones the signed-in teacher teaches. */
export interface CoursesSource {
  state: LoadState;
  rows: CourseRow[];
}

export const useCoursesSource: (mine: boolean) => CoursesSource = usesApi("school") ? useApiCoursesSource : useDemoCoursesSource;

function useDemoCoursesSource(mine: boolean): CoursesSource {
  const d = useSchoolData();
  const myTeacher = useMyTeacher();
  const count = (id: ID, key: "modules" | "contents" | "assessments") => (d[key] as { courseId: string }[]).filter((x) => x.courseId === id).length;
  const courses = mine ? d.courses.filter((c) => c.teacherId === myTeacher?.id) : d.courses;
  return {
    state: READY,
    rows: courses
      .map((c) => {
        const subject = d.byId.subject.get(c.subjectId);
        const cls = d.byId.class.get(c.classId);
        return {
          ...c,
          subjectName: subject?.name ?? "",
          subjectColor: subject?.color ?? "",
          subjectThumbnail: subject?.thumbnailUrl,
          className: cls?.name ?? "",
          classThumbnail: cls?.thumbnailUrl,
          classLevel: cls?.level ?? "",
          teacherName: teacherName(d.byId.teacher.get(c.teacherId)),
          students: d.enrollments.filter((e) => e.classId === c.classId && e.subjectId === c.subjectId).length,
          sections: count(c.id, "modules"),
          items: count(c.id, "contents"),
          publishedItems: d.contents.filter((x) => x.courseId === c.id && x.published).length,
          assessments: count(c.id, "assessments"),
        };
      })
      .sort((a, b) => a.title.localeCompare(b.title)),
  };
}

export const toCourseRow = (at: { schoolId: ID; sessionId: ID }, c: ApiCourse): CourseRow => ({
  ...toCourse(at, c),
  subjectName: c.subject.name,
  subjectColor: c.subject.color,
  subjectThumbnail: c.subject.thumbnail_url ?? undefined,
  className: c.class.name,
  classThumbnail: c.class.thumbnail_url ?? undefined,
  classLevel: c.class.level,
  teacherName: c.teacher.name,
  students: c.counts.students,
  sections: c.counts.sections,
  items: c.counts.items,
  publishedItems: c.counts.published_items,
  assessments: null,
});

// The server answers a teacher with the courses they teach, so `mine` changes nothing here.
function useApiCoursesSource(): CoursesSource {
  const { schoolId, sessionId } = useScope();
  const q = useApiCourses(schoolId, sessionId);
  const at = { schoolId: schoolId!, sessionId: sessionId! };
  return { state: loadState(!!sessionId, q), rows: (q.data ?? []).map((c) => toCourseRow(at, c)) };
}

// ------------------------------------------------------------------ one course

/** A course's page on the server: its header and the Content tab. */
export interface CourseSource {
  state: LoadState;
  course: CourseRow | undefined;
  /** Lessons, and how many of them have outcomes and indicators written (spec section 25.2). */
  lessons: { total: number; complete: number };
  /** Published and all, for a quick count. */
  published: number;
}

/** Only the server's course page reads this; the demo's workspace reads the store itself. */
export function useApiCourseSource(id: ID): CourseSource {
  const { schoolId, sessionId } = useScope();
  const q = useApiCourse(schoolId, sessionId, id);
  const items = (q.data?.sections ?? []).flatMap((s) => s.items ?? []);
  const lessons = items.filter((i) => isLesson(i));
  const live = items.filter((i) => isLive({ published: i.published, availableFrom: i.available_from ?? undefined }));
  return {
    state: loadState(!!sessionId, q),
    course: q.data ? toCourseRow({ schoolId: schoolId!, sessionId: sessionId! }, q.data) : undefined,
    lessons: { total: lessons.length, complete: lessons.filter((i) => i.counts.outcomes > 0 && i.counts.indicators > 0).length },
    published: live.length,
  };
}
