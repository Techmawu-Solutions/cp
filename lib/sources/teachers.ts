"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createTeacher } from "@/lib/actions";
import { toTeacher, useApiTeachers, type ApiTeacher } from "@/lib/api/academic";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { sum } from "@/lib/helpers";
import { useSchoolData } from "@/lib/queries";
import { loadState, READY, type LoadState } from "@/lib/sources/load";
import { sendSignInEmail } from "@/lib/sources/sign-in-email";
import { nameFields } from "@/lib/names";
import { teacherName, useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import type { ID, Teacher } from "@/lib/types";
import type { TeacherValues } from "@/components/forms/people-forms";

export interface TeacherRow extends Teacher {
  email: string;
  /** The platform username. */
  username: string;
  avatarColor?: string;
  avatarUrl?: string;
  lastActive?: string;
  classCount: number;
}

/** The Teachers page (spec section 20). */
export interface TeachersSource {
  state: LoadState;
  rows: TeacherRow[];
  /** Emails in use, where the page knows them; the server checks for itself. */
  takenEmails: string[];
  /** Answers with the new teacher's id. */
  create: (v: TeacherValues) => Promise<ID>;
}

export const useTeachersSource: () => TeachersSource = usesApi("school") ? useApiSource : useDemoSource;

function useDemoSource(): TeachersSource {
  const d = useSchoolData();
  const users = useStore((s) => s.users);
  return {
    state: READY,
    takenEmails: users.flatMap((u) => (u.email ? [u.email.toLowerCase()] : [])),
    rows: d.teachers.map((t) => {
      const u = users.find((x) => x.id === t.userId);
      return { ...t, email: u?.email ?? "", username: u?.username ?? "", avatarColor: u?.avatarColor, avatarUrl: u?.avatarUrl, lastActive: u?.lastActive, classCount: d.teachingAssignments.filter((a) => a.teacherId === t.id).length };
    }),
    create: async (v) => createTeacher(d.schoolId!, v).id,
  };
}

const toRow = (schoolId: ID, t: ApiTeacher): TeacherRow => ({ ...toTeacher(schoolId, t), email: t.email ?? "", username: t.username, avatarColor: t.avatar_color, avatarUrl: t.avatar_url ?? undefined, lastActive: t.last_active_at ?? undefined, classCount: t.classes_count });

const teacherBody = (v: TeacherValues) => ({
  title: v.title,
  first_name: v.firstName.trim(),
  middle_name: v.middleName?.trim() || null,
  last_name: v.lastName.trim(),
  gender: v.gender,
  email: v.email.trim(),
  phone: v.phone.trim(),
  staff_number: v.staffNumber.trim(),
  specialization: v.specialization.trim(),
  status: v.status,
});

function useApiSource(): TeachersSource {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const teachers = useApiTeachers(schoolId, sessionId);
  return {
    state: loadState(!!schoolId, teachers),
    takenEmails: [],
    rows: (teachers.data ?? []).map((t) => toRow(schoolId!, t)),
    create: async (v) => {
      const { data } = await unwrap(api.POST("/v1/teachers", { headers: scope(schoolId!, sessionId), body: teacherBody(v) }));
      await refreshSchool(client, schoolId!);
      return data.id;
    },
  };
}

// ------------------------------------------------------------------ one teacher

export interface TeacherSource {
  state: LoadState;
  teacher: TeacherRow | undefined;
  takenEmails: string[];
  /** What they teach this session. `details` counts the work in each course, where courses have moved. */
  courses: { id: ID; title: string; details?: string }[];
  /** How many students they teach; null where it isn't known. */
  studentCount: number | null;
  /** Live classes, content and grading (spec section 49); null until those have moved to the server. */
  activity: { conducted: number; hours: number; content: number; assessments: number; graded: number } | null;
  /** The school lets every teacher download recordings. */
  everyoneDownloads: boolean;
  update: (v: TeacherValues) => unknown;
  setDownloads: (allowed: boolean) => unknown;
  /** Sends the invitation again, or a link to choose a new password. Answers with what to tell the administrator. Server only. */
  signInEmail: { label: string; send: () => Promise<string> } | null;
}

export const useTeacherSource: (id: ID) => TeacherSource = usesApi("school") ? useApiTeacherSource : useDemoTeacherSource;

function useDemoTeacherSource(id: ID): TeacherSource {
  const d = useSchoolData();
  const { rows } = useDemoSource();
  const users = useStore((s) => s.users);
  const teacher = rows.find((t) => t.id === id);
  const courses = d.courses.filter((c) => c.teacherId === id);
  const ended = d.liveSessions.filter((l) => l.teacherId === id && l.status === "ended");
  const assessments = d.assessments.filter((a) => a.teacherId === id);
  return {
    state: READY,
    teacher,
    takenEmails: users.flatMap((u) => (u.id !== teacher?.userId && u.email ? [u.email.toLowerCase()] : [])),
    studentCount: new Set(d.enrollments.filter((e) => courses.some((c) => c.classId === e.classId && c.subjectId === e.subjectId)).map((e) => e.studentId)).size,
    courses: courses.map((c) => ({
      id: c.id,
      title: c.title,
      details: `${d.enrollments.filter((e) => e.classId === c.classId && e.subjectId === c.subjectId).length} students · ${d.contents.filter((x) => x.courseId === c.id).length} items · ${d.assessments.filter((a) => a.courseId === c.id).length} assessments`,
    })),
    activity: {
      conducted: ended.length,
      hours: sum(ended, (l) => (l.endedAt && l.startedAt ? (Date.parse(l.endedAt) - Date.parse(l.startedAt)) / 3_600_000 : 0)),
      content: d.contents.filter((c) => courses.some((k) => k.id === c.courseId)).length,
      assessments: assessments.length,
      graded: d.submissions.filter((s) => s.score != null && assessments.some((a) => a.id === s.assessmentId)).length,
    },
    everyoneDownloads: !!d.school?.contentProtection?.teacherRecordingDownloads,
    update: (v) => {
      const st = useStore.getState();
      const { email, ...rest } = v;
      st.update("teachers", id, rest);
      st.update("users", teacher!.userId, { ...nameFields(v), name: teacherName({ ...teacher!, ...v }), email, phone: v.phone });
      st.audit({ schoolId: d.schoolId, action: "Teacher updated", target: `${v.title} ${v.lastName}`, category: "user" });
    },
    setDownloads: (allowed) => {
      const st = useStore.getState();
      st.update("teachers", id, { canDownloadRecordings: allowed });
      st.audit({ schoolId: d.schoolId, action: allowed ? "Recording downloads allowed" : "Recording downloads removed", target: `${teacher!.title} ${teacher!.firstName} ${teacher!.lastName}`, category: "user" });
    },
    signInEmail: null,
  };
}

function useApiTeacherSource(id: ID): TeacherSource {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const call = { params: { path: { teacher: id } }, headers: schoolId ? scope(schoolId, sessionId) : {} };
  const { data, ...one } = useQuery({
    queryKey: schoolKey(schoolId, "teachers", sessionId, id),
    queryFn: async () => (await unwrap(api.GET("/v1/teachers/{teacher}", call))).data,
    enabled: !!schoolId,
    retry: retryUnlessRefused,
  });
  const missing = one.error instanceof ApiError && one.error.status === 404;
  const refresh = () => refreshSchool(client, schoolId!);
  return {
    state: missing ? READY : loadState(!!schoolId, { ...one, data }),
    teacher: data ? toRow(schoolId!, data) : undefined,
    takenEmails: [],
    courses: (data?.teaching ?? []).map((t) => ({ id: `${t.class.id}:${t.subject.id}`, title: `${t.subject.name} — ${t.class.name}` })),
    studentCount: null,
    activity: null,
    everyoneDownloads: false,
    update: async (v) => {
      await unwrap(api.PATCH("/v1/teachers/{teacher}", { ...call, body: teacherBody(v) }));
      await refresh();
    },
    setDownloads: async (allowed) => {
      await unwrap(api.PUT("/v1/teachers/{teacher}/recording-downloads", { ...call, body: { allowed } }));
      await refresh();
    },
    signInEmail: data && data.account_status !== "disabled" ? sendSignInEmail(schoolId!, data.user_id, data.account_status === "invited") : null,
  };
}
