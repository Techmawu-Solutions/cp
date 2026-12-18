"use client";

import { useApiStudentWork, workAssessment } from "@/lib/api/student-work";
import { usesApi } from "@/lib/api/mode";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useStudentData, type WorkState } from "@/lib/student";
import { useScope } from "@/lib/session";
import type { Assessment, ID } from "@/lib/types";

/** One piece of a student's work in their lists: the assessment, where it stands, and their score once graded. */
export interface WorkRow {
  id: ID;
  a: Assessment;
  state: WorkState;
  score: number | null;
  subjectName: string;
}

/**
 * The signed-in student's assignments, quizzes and assessments this session
 * (spec sections 35 to 37): from the demo store, or from the server.
 */
export interface StudentWorkSource {
  state: LoadState;
  rows: WorkRow[];
}

function useDemoStudentWork(): StudentWorkSource {
  const s = useStudentData();
  return {
    state: READY,
    rows: s.assessments.map((a) => ({ id: a.id, a, state: s.stateOf(a), score: s.submissionFor(a)?.score ?? null, subjectName: s.d.byId.subject.get(a.subjectId)?.name ?? "" })),
  };
}

function useServerStudentWork(): StudentWorkSource {
  const { schoolId, sessionId } = useScope();
  const q = useApiStudentWork(schoolId, sessionId);
  return {
    state: loadState(!!sessionId, q),
    rows: (q.data ?? []).map((w) => ({ id: w.id, a: workAssessment(schoolId!, sessionId!, w), state: w.state, score: w.submission?.score ?? null, subjectName: w.subject_name })),
  };
}

export const useStudentWork: () => StudentWorkSource = usesApi("school") ? useServerStudentWork : useDemoStudentWork;
