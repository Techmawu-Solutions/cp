"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { assignTeacher, enroll, placeStudents } from "@/lib/actions";
import { needsActivation } from "@/lib/activation";
import { toClass, toProgramme, toStudent, toTeacher, useApiClass, useApiClassStudents, useApiClasses, useApiProgrammes, useApiSubjects, useApiTeachers } from "@/lib/api/academic";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { uid } from "@/lib/helpers";
import { useSchoolData } from "@/lib/queries";
import { loadState, READY, Refused, type LoadState } from "@/lib/sources/load";
import { teacherName, useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { ID, Programme, SchoolClass, Student, Teacher } from "@/lib/types";
import type { ClassValues } from "@/components/academic/forms";
import { thumbnailChange } from "@/lib/images";

export interface ClassRow extends SchoolClass {
  programmeName: string;
  teacherName: string;
  subjectCount: number;
  studentCount: number;
}

/** The Classes page (spec section 18). */
export interface ClassesSource {
  state: LoadState;
  rows: ClassRow[];
  programmes: Programme[];
  teachers: Teacher[];
  /** Answers with the new class's id. */
  create: (v: ClassValues) => Promise<ID>;
}

export const useClassesSource: () => ClassesSource = usesApi("school") ? useApiClassesSource : useDemoClassesSource;

const UNASSIGNED = teacherName(null);

/** Vacation Classes: the programmes a year group is offered to, by name; "" when it's every one. */
const offeredNames = (c: Pick<SchoolClass, "programmeIds">, programmes: { id: ID; name: string }[]) => programmes.filter((p) => c.programmeIds?.includes(p.id)).map((p) => p.name).sort().join(", ");

/** Demo mode: the row a Vacation year group for every programme belongs to, made when first needed (cpback VacationProgrammes::all). */
function programmeOrAll(schoolId: ID, sessionId: ID, programmeId: ID): ID {
  if (programmeId) return programmeId;
  const st = useStore.getState();
  const all = st.programmes.find((p) => p.sessionId === sessionId && p.coversAll);
  if (all) return all.id;
  const id = uid("prg");
  st.insert("programmes", { id, schoolId, sessionId, name: "All programmes", code: "ALL-PROGRAMMES", description: "", status: "active", coversAll: true });
  return id;
}

function useDemoClassesSource(): ClassesSource {
  const d = useSchoolData();
  const stored = useStore((s) => s.programmes);
  return {
    state: READY,
    programmes: d.programmes,
    teachers: d.teachers,
    rows: d.classes.map((c) => ({
      ...c,
      programmeName: offeredNames(c, stored) || (stored.find((p) => p.id === c.programmeId)?.name ?? ""),
      teacherName: teacherName(d.byId.teacher.get(c.classTeacherId ?? "")),
      subjectCount: new Set(d.teachingAssignments.filter((t) => t.classId === c.id).map((t) => t.subjectId)).size,
      studentCount: d.placements.filter((p) => p.classId === c.id).length,
    })),
    create: async (v) => {
      const st = useStore.getState();
      const id = uid("cls");
      st.insert("classes", { id, schoolId: d.schoolId!, sessionId: d.sessionId!, name: v.name.trim(), programmeId: programmeOrAll(d.schoolId!, d.sessionId!, v.programmeId), programmeIds: v.programmeIds, level: v.level, classTeacherId: v.classTeacherId || undefined, capacity: v.capacity, status: v.status, thumbnailUrl: v.thumbnail || undefined });
      st.audit({ schoolId: d.schoolId, action: "Class created", target: v.name, category: "academic" });
      return id;
    },
  };
}

const classBody = (v: ClassValues) => ({ name: v.name.trim(), programme_id: v.programmeId || null, programme_ids: v.programmeIds, level: v.level, class_teacher_id: v.classTeacherId || null, capacity: v.capacity, status: v.status });

/** Saves the form's picture after the class itself (spec section 18). */
async function saveClassThumbnail(schoolId: ID, sessionId: ID | null, id: ID, before: string | undefined, after: string) {
  const change = thumbnailChange(before, after);
  const call = { params: { path: { class: id } }, headers: scope(schoolId, sessionId) };
  if (change === "remove") await unwrap(api.DELETE("/v1/classes/{class}/thumbnail", call));
  else if (change) await unwrap(api.PUT("/v1/classes/{class}/thumbnail", { ...call, body: { image: change.put } }));
}

function useApiClassesSource(): ClassesSource {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const classes = useApiClasses(schoolId, sessionId);
  const programmes = useApiProgrammes(schoolId, sessionId);
  const teachers = useApiTeachers(schoolId, sessionId);
  const at = { schoolId: schoolId!, sessionId: sessionId! };
  return {
    state: loadState(!!sessionId, classes),
    programmes: (programmes.data ?? []).map((p) => toProgramme(at, p)),
    teachers: (teachers.data ?? []).map((t) => toTeacher(schoolId!, t)),
    rows: (classes.data ?? []).map((c) => ({ ...toClass(at, c), programmeName: offeredNames({ programmeIds: c.programme_ids }, programmes.data ?? []) || c.programme.name, teacherName: c.class_teacher?.name ?? UNASSIGNED, subjectCount: c.counts.subjects, studentCount: c.counts.students })),
    create: async (v) => {
      const { data } = await unwrap(api.POST("/v1/classes", { headers: scope(schoolId!, sessionId), body: classBody(v) }));
      try {
        await saveClassThumbnail(schoolId!, sessionId, data.id, undefined, v.thumbnail);
      } finally {
        await refreshSchool(client, schoolId!);
      }
      return data.id;
    },
  };
}

// ------------------------------------------------------------------ one class

export interface RosterRow extends Student {
  subjectCount: number;
  /** No email and no password yet: a printed slip gets them in (spec section 10.1). */
  needsSlip: boolean;
}

export interface ClassSource {
  state: LoadState;
  cls: ClassRow | undefined;
  roster: RosterRow[];
  subjects: { id: ID; subjectId: ID; name: string; color: string; teacherName: string; enrolled: number }[];
  programmes: Programme[];
  teachers: Teacher[];
  otherNames: string[];
  /** The session's subjects, for adding one to the class. */
  allSubjects: { id: ID; name: string }[];
  update: (v: ClassValues) => unknown;
  removeStudents: (ids: ID[]) => unknown;
  addStudents: (ids: ID[], registerSubjects: boolean) => unknown;
  addSubject: (subjectId: ID, teacherId: ID, registerStudents: boolean) => unknown;
}

export const useClassSource: (id: ID) => ClassSource = usesApi("school") ? useApiClassSource : useDemoClassSource;

function useDemoClassSource(id: ID): ClassSource {
  const d = useSchoolData();
  const users = useStore((s) => s.users);
  const passwords = useStore((s) => s.passwords);
  const { rows } = useDemoClassesSource();
  return {
    state: READY,
    cls: rows.find((c) => c.id === id),
    programmes: d.programmes,
    teachers: d.teachers,
    otherNames: d.classes.filter((c) => c.id !== id).map((c) => c.name),
    allSubjects: d.subjects,
    roster: d.placements
      .filter((p) => p.classId === id)
      .map((p) => d.byId.student.get(p.studentId))
      .filter((s): s is Student => !!s)
      .map((s) => ({ ...s, subjectCount: d.enrollments.filter((e) => e.studentId === s.id).length, needsSlip: s.status === "active" && needsActivation(users.find((u) => u.id === s.userId), passwords) })),
    subjects: d.teachingAssignments
      .filter((t) => t.classId === id)
      .flatMap((t) => {
        const subject = d.byId.subject.get(t.subjectId);
        return subject ? [{ id: t.id, subjectId: subject.id, name: subject.name, color: subject.color, teacherName: teacherName(d.byId.teacher.get(t.teacherId)), enrolled: d.enrollments.filter((e) => e.classId === id && e.subjectId === t.subjectId).length }] : [];
      }),
    update: (v) => {
      const st = useStore.getState();
      const { thumbnail, ...rest } = v;
      const cls = st.classes.find((c) => c.id === id);
      const first = cls?.overflowOf ?? id;
      // Every group of a year group is offered to the same programmes.
      const family = st.classes.filter((c) => c.id === first || c.overflowOf === first);
      const lost = v.programmeIds.length === 0 ? [] : (cls?.programmeIds?.length ? cls.programmeIds : st.programmes.filter((p) => p.sessionId === d.sessionId && !p.coversAll).map((p) => p.id)).filter((p) => !v.programmeIds.includes(p));
      if (lost.length > 0 && st.classes.some((c) => family.some((f) => f.id === c.groupOf))) throw new Refused("Some subjects are split by programme. Undo that in Teacher Matching first.");
      for (const c of family) st.update("classes", c.id, { programmeIds: v.programmeIds });
      st.update("classes", id, { ...rest, name: v.name.trim(), programmeId: programmeOrAll(d.schoolId!, d.sessionId!, v.programmeId), classTeacherId: v.classTeacherId || undefined, thumbnailUrl: thumbnail || undefined });
      st.audit({ schoolId: d.schoolId, action: "Class updated", target: v.name, category: "academic" });
    },
    removeStudents: (ids) => {
      const st = useStore.getState();
      st.removeWhere("placements", (p) => p.classId === id && ids.includes(p.studentId));
      st.audit({ schoolId: d.schoolId, action: "Students removed from class", target: `${ids.length} ← ${d.byId.class.get(id)?.name}`, category: "academic" });
    },
    addStudents: (ids, autoEnroll) => placeStudents(d.schoolId!, d.sessionId!, ids, id, { autoEnroll }),
    addSubject: (subjectId, teacherId, registerStudents) => {
      const existingForTeacher = d.teachingAssignments.filter((t) => t.subjectId === subjectId && t.teacherId === teacherId).map((t) => t.classId);
      assignTeacher(d.schoolId!, d.sessionId!, subjectId, teacherId, [...existingForTeacher, id]);
      if (registerStudents) enroll(d.schoolId!, d.sessionId!, id, d.placements.filter((p) => p.classId === id).map((p) => p.studentId), [subjectId]);
    },
  };
}

function useApiClassSource(id: ID): ClassSource {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const { data: cls, ...one } = useApiClass(schoolId, sessionId, id);
  const students = useApiClassStudents(schoolId, sessionId, id);
  const classes = useApiClasses(schoolId, sessionId);
  const programmes = useApiProgrammes(schoolId, sessionId);
  const subjects = useApiSubjects(schoolId, sessionId);
  const teachers = useApiTeachers(schoolId, sessionId);
  const at = { schoolId: schoolId!, sessionId: sessionId! };
  // A class of another session, or of another school: the page says it isn't in this one.
  const missing = (one.error instanceof ApiError && one.error.status === 404) || (!!cls && cls.session_id !== sessionId);
  const call = { params: { path: { class: id } }, headers: schoolId ? scope(schoolId, sessionId) : {} };
  const refresh = () => refreshSchool(client, schoolId!);
  return {
    state: missing ? READY : loadState(!!sessionId, { ...one, data: cls }, students),
    cls: cls && !missing ? { ...toClass(at, cls), programmeName: cls.programme.name, teacherName: cls.class_teacher?.name ?? UNASSIGNED, subjectCount: cls.counts.subjects, studentCount: cls.counts.students } : undefined,
    programmes: (programmes.data ?? []).map((p) => toProgramme(at, p)),
    teachers: (teachers.data ?? []).map((t) => toTeacher(schoolId!, t)),
    otherNames: (classes.data ?? []).filter((c) => c.id !== id).map((c) => c.name),
    allSubjects: subjects.data ?? [],
    roster: (students.data ?? []).map((s) => ({ ...toStudent(schoolId!, s), subjectCount: s.subjects_count, needsSlip: s.needs_slip })),
    subjects: (cls?.subjects ?? []).map((s) => ({ id: s.id, subjectId: s.id, name: s.name, color: s.color, teacherName: s.teacher.name, enrolled: s.students_count })),
    update: async (v) => {
      await unwrap(api.PATCH("/v1/classes/{class}", { ...call, body: classBody(v) }));
      try {
        await saveClassThumbnail(schoolId!, sessionId, id, cls?.thumbnail_url ?? undefined, v.thumbnail);
      } finally {
        await refresh();
      }
    },
    removeStudents: async (ids) => {
      await unwrap(api.POST("/v1/classes/{class}/placements/remove", { ...call, body: { student_ids: ids } }));
      await refresh();
    },
    addStudents: async (ids, registerSubjects) => {
      await unwrap(api.POST("/v1/classes/{class}/placements", { ...call, body: { student_ids: ids, register_subjects: registerSubjects } }));
      await refresh();
    },
    addSubject: async (subjectId, teacherId, registerStudents) => {
      await unwrap(api.POST("/v1/classes/{class}/subjects", { ...call, body: { subject_id: subjectId, teacher_id: teacherId, register_students: registerStudents } }));
      await refresh();
    },
  };
}

// ------------------------------------------------------------------ students who could join the class

export interface Candidate extends Student {
  /** The class they're in now; they'd move. */
  currentClass?: string;
}

const SHOWN = 100;

/** Current students outside the class who match the search, at most a hundred. */
export const useClassCandidates: (classId: ID, search: string, open: boolean) => { rows: Candidate[]; pending: boolean } = usesApi("school") ? useApiCandidates : useDemoCandidates;

function useDemoCandidates(classId: ID, search: string) {
  const d = useSchoolData();
  const rows = d.students
    .filter((s) => d.classOf.get(s.id) !== classId && s.status === "active" && `${s.firstName} ${s.lastName} ${s.studentNumber}`.toLowerCase().includes(search.toLowerCase()))
    .slice(0, SHOWN)
    .map((s) => ({ ...s, currentClass: d.byId.class.get(d.classOf.get(s.id) ?? "")?.name }));
  return { rows, pending: false };
}

function useApiCandidates(classId: ID, search: string, open: boolean) {
  const { schoolId, sessionId } = useScope();
  const q = search.trim();
  const found = useQuery({
    queryKey: schoolKey(schoolId, "students", sessionId, "candidates", q),
    queryFn: async ({ signal }) => {
      // Waits for a pause in the typing; a newer search cancels this one.
      await new Promise((r) => setTimeout(r, q ? 250 : 0));
      signal.throwIfAborted();
      return (await unwrap(api.GET("/v1/students", { params: { query: { status: "active", per_page: SHOWN, ...(q ? { q } : {}) } }, headers: scope(schoolId!, sessionId), signal }))).data;
    },
    enabled: open && !!schoolId && !!sessionId,
    placeholderData: (before) => before,
    retry: retryUnlessRefused,
  });
  const rows = (found.data ?? []).filter((s) => s.class?.id !== classId).map((s) => ({ ...toStudent(schoolId!, s), currentClass: s.class?.name ?? undefined }));
  return { rows, pending: found.isPending };
}
