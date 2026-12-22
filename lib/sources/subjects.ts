"use client";

import { useQueryClient } from "@tanstack/react-query";
import { assignTeacher } from "@/lib/actions";
import { toProgramme, toSubject, useApiClasses, useApiProgrammes, useApiSubjects, useApiTeachers } from "@/lib/api/academic";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, scope } from "@/lib/api/workspace";
import { useSchoolData } from "@/lib/queries";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { ID, Programme, Subject } from "@/lib/types";
import type { SubjectValues } from "@/components/academic/forms";
import { thumbnailChange } from "@/lib/images";

export interface SubjectRow extends Subject {
  programmeName?: string;
  studentCount: number;
  /** One per class it is taught in. `short` is how the lists name the teacher. */
  teaching: { classId: ID; className: string; teacherId: ID; short: string }[];
}

/** The Subjects page (spec sections 19 and 20). */
export interface SubjectsSource {
  state: LoadState;
  rows: SubjectRow[];
  programmes: Programme[];
  teachers: { id: ID; name: string }[];
  classes: { id: ID; name: string; programmeId: ID }[];
  save: (s: Subject, v: SubjectValues) => unknown;
  remove: (s: Subject) => unknown;
  /** Every class this teacher teaches the subject in; the ones left out lose them. */
  assign: (subjectId: ID, teacherId: ID, classIds: ID[]) => unknown;
}

export const useSubjectsSource: () => SubjectsSource = usesApi("school") ? useApiSource : useDemoSource;

function useDemoSource(): SubjectsSource {
  const d = useSchoolData();
  return {
    state: READY,
    programmes: d.programmes,
    classes: d.classes,
    teachers: d.teachers.map((t) => ({ id: t.id, name: `${t.title} ${t.firstName} ${t.lastName}` })),
    rows: d.subjects.map((s) => ({
      ...s,
      programmeName: s.programmeId ? d.byId.programme.get(s.programmeId)?.name : undefined,
      studentCount: d.enrollments.filter((e) => e.subjectId === s.id).length,
      teaching: d.teachingAssignments
        .filter((t) => t.subjectId === s.id)
        .map((t) => {
          const teacher = d.byId.teacher.get(t.teacherId);
          return { classId: t.classId, className: d.byId.class.get(t.classId)?.name ?? "", teacherId: t.teacherId, short: teacher ? `${teacher.title} ${teacher.lastName}` : "" };
        }),
    })),
    save: (s, v) => {
      const st = useStore.getState();
      const { thumbnail, ...rest } = v;
      st.update("subjects", s.id, { ...rest, code: v.code.toUpperCase(), programmeId: v.programmeId || undefined, thumbnailUrl: thumbnail || undefined });
      st.audit({ schoolId: d.schoolId, action: "Subject updated", target: v.name, category: "academic" });
    },
    remove: (s) => {
      const st = useStore.getState();
      st.removeWhere("teachingAssignments", (t) => t.subjectId === s.id);
      st.removeWhere("enrollments", (e) => e.subjectId === s.id);
      st.remove("subjects", s.id);
      st.audit({ schoolId: d.schoolId, action: "Subject deleted", target: s.name, category: "academic" });
    },
    assign: (subjectId, teacherId, classIds) => assignTeacher(d.schoolId!, d.sessionId!, subjectId, teacherId, classIds),
  };
}

function useApiSource(): SubjectsSource {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const subjects = useApiSubjects(schoolId, sessionId);
  // The filter and the Assign dialog read these; a role without one of them still gets its subjects.
  const programmes = useApiProgrammes(schoolId, sessionId);
  const classes = useApiClasses(schoolId, sessionId);
  const teachers = useApiTeachers(schoolId, sessionId);
  const headers = schoolId ? scope(schoolId, sessionId) : {};
  const at = { schoolId: schoolId!, sessionId: sessionId! };
  return {
    state: loadState(!!sessionId, subjects),
    programmes: (programmes.data ?? []).map((p) => toProgramme(at, p)),
    classes: (classes.data ?? []).map((c) => ({ id: c.id, name: c.name, programmeId: c.programme.id })),
    teachers: (teachers.data ?? []).map((t) => ({ id: t.id, name: `${t.title} ${t.first_name} ${t.last_name}` })),
    rows: (subjects.data ?? []).map((s) => ({
      ...toSubject(at, s),
      programmeName: s.programme?.name,
      studentCount: s.students_count ?? 0,
      teaching: (s.teaching ?? []).map((t) => ({ classId: t.class.id, className: t.class.name, teacherId: t.teacher.id, short: t.teacher.name })),
    })),
    // The name and code are the catalogue's.
    save: async (s, v) => {
      await unwrap(api.PATCH("/v1/subjects/{subject}", { params: { path: { subject: s.id } }, headers, body: { description: v.description || null, color: v.color, programme_id: v.programmeId || null } }));
      // The picture after the rest (spec section 19).
      const change = thumbnailChange(s.thumbnailUrl, v.thumbnail);
      const call = { params: { path: { subject: s.id } }, headers };
      try {
        if (change === "remove") await unwrap(api.DELETE("/v1/subjects/{subject}/thumbnail", call));
        else if (change) await unwrap(api.PUT("/v1/subjects/{subject}/thumbnail", { ...call, body: { image: change.put } }));
      } finally {
        await refreshSchool(client, schoolId!);
      }
    },
    remove: async (s) => {
      await unwrap(api.DELETE("/v1/subjects/{subject}", { params: { path: { subject: s.id } }, headers }));
      await refreshSchool(client, schoolId!);
    },
    assign: async (subjectId, teacherId, classIds) => {
      await unwrap(api.PUT("/v1/subjects/{subject}/teacher", { params: { path: { subject: subjectId } }, headers, body: { teacher_id: teacherId, class_ids: classIds } }));
      await refreshSchool(client, schoolId!);
    },
  };
}
