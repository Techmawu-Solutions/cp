"use client";

import { infoOf, toAssessment, useApiAssessments, type AssessmentInfo } from "@/lib/api/assessments";
import { usesApi } from "@/lib/api/mode";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useSchoolData } from "@/lib/queries";
import { teacherName, useMyTeacher, useScope } from "@/lib/session";
import type { Assessment, ID } from "@/lib/types";

/**
 * The assessments a page lists (spec sections 35 to 38): from the demo store,
 * or from the server, where a teacher gets their own courses' assessments
 * and school staff the whole session's. `info` gives what each row shows
 * beside the assessment.
 */
export interface AssessmentListSource {
  state: LoadState;
  rows: Assessment[];
  info: (a: Assessment) => AssessmentInfo & { teacher: string };
}

export interface AssessmentFilter {
  /** Only the signed-in teacher's own (the demo; the server does this by itself). */
  mine?: boolean;
  courseId?: ID;
  type?: string | null;
}

function useDemoAssessmentList(filter: AssessmentFilter): AssessmentListSource {
  const d = useSchoolData();
  const me = useMyTeacher();
  const rows = d.assessments.filter((a) => (!filter.mine || a.teacherId === me?.id) && (!filter.courseId || a.courseId === filter.courseId) && (!filter.type || a.type === filter.type));
  return {
    state: READY,
    rows,
    info: (a) => {
      const subs = d.submissions.filter((s) => s.assessmentId === a.id);
      const subject = d.byId.subject.get(a.subjectId)?.name;
      const cls = d.byId.class.get(a.classId)?.name;
      return { courseTitle: `${subject ?? ""} — ${cls ?? ""}`, submitted: subs.length, graded: subs.filter((s) => s.status === "graded").length, questions: a.questions.length, teacher: teacherName(d.byId.teacher.get(a.teacherId)) };
    },
  };
}

function useServerAssessmentList(filter: AssessmentFilter): AssessmentListSource {
  const { schoolId, sessionId } = useScope();
  const q = useApiAssessments(schoolId, sessionId, { courseId: filter.courseId, type: filter.type });
  const data = q.data ?? [];
  const rows = data.map((a) => toAssessment(schoolId!, a));
  const byId = new Map(data.map((a) => [a.id, a]));
  return {
    state: loadState(!!sessionId, q),
    rows,
    info: (a) => {
      const api = byId.get(a.id);
      return api ? { ...infoOf(api), teacher: api.teacher_name } : { courseTitle: "", submitted: 0, graded: 0, questions: a.questions.length, teacher: "" };
    },
  };
}

export const useAssessmentList: (filter: AssessmentFilter) => AssessmentListSource = usesApi("school") ? useServerAssessmentList : useDemoAssessmentList;
