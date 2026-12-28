"use client";

import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { changeClass } from "@/lib/actions";
import { toStudent, useApiClasses, type ApiStudent } from "@/lib/api/academic";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { fmtDate } from "@/lib/helpers";
import { isLive } from "@/lib/publishing";
import { classWindow, studentPerformance, useSchoolData, type ClassWindow } from "@/lib/queries";
import type { Guardian } from "@/lib/sources/guardians";
import { loadState, READY, Refused, type LoadState } from "@/lib/sources/load";
import { sendSignInEmail } from "@/lib/sources/sign-in-email";
import { classOption, serverForm, systemIds, studentBody, type ClassOption, type StudentFormInfo } from "@/lib/sources/students";
import { nameFields } from "@/lib/names";
import { sessionLabel, teacherName, useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import { studentRules, takenIndexNumbers } from "@/lib/students";
import type { Assessment, Course, ID, Student, Submission } from "@/lib/types";
import type { StudentValues } from "@/components/forms/people-forms";

export interface StudentSubject {
  key: string;
  name: string;
  /** Who teaches it, and from or until when when the student moved class. */
  note: string;
  /** Percent of the course's items done, and the overall mark; absent until courses have moved to the server. */
  progress?: number;
  overall?: number | null;
}

/** One student's page (spec section 22). */
export interface StudentSource {
  state: LoadState;
  student: Student | undefined;
  /** The school username, when one has been issued. */
  issuedUsername?: string;
  platformUsername: string;
  email?: string;
  avatarColor?: string;
  avatarUrl?: string;
  lastActive?: string;
  cls?: { id: ID; name: string; level: string };
  /** Vacation Classes: the programme given when registering (spec section 49.1.4). */
  programme?: string;
  subjects: StudentSubject[];
  /** One row per session: the class, and moves within it (spec sections 22.4 and 22.5). */
  history: { id: ID; session: string; value: string }[];
  guardians: Guardian[];
  /** Marks, work handed in and attendance; null until those have moved to the server. */
  learning: { attendance: ReturnType<typeof useSchoolData>["attendance"]; submissions: (Submission & { assessment?: Assessment; courseTitle?: string })[]; liveTitle: (id: ID | undefined) => string | undefined } | null;
  form: StudentFormInfo;
  update: (v: StudentValues) => unknown;
  /** Hasn't chosen a first password yet. */
  invited: boolean;
  /** Sends a link to choose a password. Answers with what to tell the administrator. */
  signInEmail: { label: string; send: () => Promise<string>; note?: string } | null;
  transferOut?: import("@/lib/api/transfers").ApiTransfer | null;
  transferIn?: import("@/lib/api/transfers").ApiTransfer | null;
}

export const useStudentSource: (id: ID) => StudentSource = usesApi("school") ? useApiSource : useDemoSource;

/** "2A1, then 2A2 from 12 Nov 2026". */
const movesText = (first: string, moves: { to: string; movedOn: string }[]) => [first, ...moves.map((m) => `then ${m.to} from ${fmtDate(m.movedOn)}`)].join(", ");

function useDemoSource(id: ID): StudentSource {
  const d = useSchoolData();
  const db = useStore();
  const student = d.byId.student.get(id);
  const user = db.users.find((u) => u.id === student?.userId);
  // One row per session: the class the student was in, so 2A1 last year and 3A1 this year both show (spec section 22.4).
  const history = useMemo(
    () =>
      db.placements
        .filter((p) => p.studentId === id)
        .map((p) => {
          const className = (classId: string) => db.classes.find((c) => c.id === classId)?.name ?? "?";
          // Moves within the session read as "2A1, then 2A2 from 12 Nov 2026" (spec section 22.5).
          const moves = db.classMoves.filter((m) => m.studentId === id && m.sessionId === p.sessionId).sort((a, b) => a.movedOn.localeCompare(b.movedOn));
          const value = movesText(className(moves[0]?.fromClassId ?? p.classId), moves.map((m) => ({ to: className(m.toClassId), movedOn: m.movedOn })));
          const session = db.academicSessions.find((x) => x.id === p.sessionId);
          return { id: p.id, session: sessionLabel(session, db.academicYears), start: session?.startDate ?? "", value };
        })
        .sort((a, b) => b.start.localeCompare(a.start)),
    [db.placements, db.academicSessions, db.academicYears, db.classes, db.classMoves, id],
  );
  const subjects = useMemo(() => {
    if (!student) return [];
    const courseOf = (e: { classId: string; subjectId: string }) => d.courses.find((c) => c.classId === e.classId && c.subjectId === e.subjectId);
    // A class the student moved out of this session shows too, with only the work from their time there (spec section 22.5).
    const rows: { course: Course; window?: ClassWindow }[] = [
      ...d.enrollments.filter((e) => e.studentId === student.id).flatMap((e) => {
        const course = courseOf(e);
        return course ? [{ course, window: classWindow(course, student.id, d) }] : [];
      }),
      ...d.pastEnrollments.filter((e) => e.studentId === student.id).flatMap((e) => {
        const course = courseOf(e);
        return course ? [{ course, window: { from: e.from, until: e.until } }] : [];
      }),
    ];
    return rows.map(({ course, window }): StudentSubject => {
      const assessments = d.assessments.filter((a) => a.courseId === course.id);
      const items = d.contents.filter((c) => c.courseId === course.id && isLive(c));
      const done = db.progress.filter((p) => p.studentId === student.id && items.some((i) => i.id === p.contentId)).length;
      return {
        key: `${course.id}:${window?.until ?? ""}`,
        name: d.byId.subject.get(course.subjectId)?.name ?? "",
        note: `${teacherName(d.byId.teacher.get(course.teacherId))}${window?.until ? ` · ${d.byId.class.get(course.classId)?.name ?? ""}, until ${fmtDate(window.until)}` : window?.from ? ` · from ${fmtDate(window.from)}` : ""}`,
        progress: items.length ? (done / items.length) * 100 : 0,
        overall: studentPerformance(student.id, assessments, d.submissions, window).overall,
      };
    });
  }, [student, d, db.progress]);
  const cls = d.byId.class.get(d.classOf.get(id) ?? "");
  return {
    state: READY,
    student: d.school ? student : undefined,
    issuedUsername: student?.schoolUsername,
    platformUsername: user?.username ?? "",
    email: user?.email,
    avatarColor: user?.avatarColor,
    avatarUrl: user?.avatarUrl,
    lastActive: user?.lastActive,
    cls,
    programme: db.programmes.find((p) => p.id === db.vacationRegistrations.find((r) => r.studentId === id && r.sessionId === d.sessionId && r.status === "paid")?.programmeId)?.name,
    subjects,
    history,
    guardians: db.guardianLinks.flatMap((l) => {
      const u = l.studentId === id ? db.users.find((x) => x.id === l.guardianUserId) : undefined;
      return u ? [{ linkId: l.id, name: u.name, email: u.email, username: u.username, phone: u.phone, relationship: l.relationship, status: u.status }] : [];
    }),
    learning: {
      attendance: d.attendance.filter((a) => a.studentId === id),
      submissions: d.submissions
        .filter((s) => s.studentId === id)
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
        .map((s) => {
          const assessment = d.byId.assessment.get(s.assessmentId);
          return { ...s, assessment, courseTitle: d.byId.course.get(assessment?.courseId ?? "")?.title };
        }),
      liveTitle: (liveId) => d.liveSessions.find((l) => l.id === liveId)?.title,
    },
    form: {
      rulesFor: () => studentRules(d.school!, cls?.level),
      takenEmails: new Set(db.users.flatMap((u) => (u.id !== student?.userId && u.email ? [u.email.toLowerCase()] : []))),
      takenSystemIds: systemIds(db.students.filter((x) => x.schoolId === d.schoolId && x.id !== id)),
      takenIndexes: takenIndexNumbers(db.students, db.schools, id),
    },
    update: (v) => {
      const st = useStore.getState();
      const { email, classId, studentNumber, ...rest } = v;
      void [classId, studentNumber];
      st.update("students", id, rest);
      st.update("users", student!.userId, { ...nameFields(v), email: email || undefined });
      st.audit({ schoolId: d.schoolId, action: "Student updated", target: `${v.firstName} ${v.lastName}`, category: "user" });
    },
    invited: user?.status === "invited",
    signInEmail: user?.email
      ? {
          label: "Email a reset link",
          note: `Prototype: password set to "password"`,
          send: async () => {
            useStore.getState().setPassword(user.id, "password");
            return "Password reset link sent";
          },
        }
      : null,
  };
}

/** The page's history and subjects from the server's answer. */
export function studentRecord(s: Pick<ApiStudent, "class_history" | "subjects">): Pick<StudentSource, "history" | "subjects"> {
  return {
    history: (s.class_history ?? []).map((h) => ({ id: h.session_id, session: h.session, value: movesText(h.moves[0]?.from ?? h.class, h.moves.map((m) => ({ to: m.to, movedOn: m.moved_on }))) })),
    subjects: (s.subjects ?? []).map((x) => ({
      key: `${x.id}:${x.class}:${x.until ?? ""}`,
      name: x.name,
      note: `${x.teacher ?? teacherName(null)}${x.until ? ` · ${x.class}, until ${fmtDate(x.until)}` : x.from ? ` · from ${fmtDate(x.from)}` : ""}`,
    })),
  };
}

function useApiSource(id: ID): StudentSource {
  const { schoolId, school, sessionId } = useScope();
  const client = useQueryClient();
  const call = { params: { path: { student: id } }, headers: schoolId ? scope(schoolId, sessionId) : {} };
  const { data, ...one } = useQuery({
    queryKey: schoolKey(schoolId, "students", sessionId, "one", id),
    queryFn: async () => (await unwrap(api.GET("/v1/students/{student}", call))).data,
    enabled: !!schoolId,
    retry: retryUnlessRefused,
  });
  const missing = one.error instanceof ApiError && one.error.status === 404;
  return {
    state: missing ? READY : loadState(!!schoolId, { ...one, data }),
    student: data ? toStudent(schoolId!, data) : undefined,
    issuedUsername: data?.school_username ?? undefined,
    platformUsername: data?.username ?? "",
    email: data?.private?.email ?? undefined,
    avatarColor: data?.avatar_color,
    avatarUrl: data?.avatar_url ?? undefined,
    lastActive: data?.last_active_at ?? undefined,
    cls: data?.class ? { id: data.class.id, name: data.class.name ?? "", level: data.class.level ?? "" } : undefined,
    programme: data?.programme ?? undefined,
    ...studentRecord(data ?? {}),
    guardians: (data?.guardians ?? []).map((g) => ({ linkId: g.id, name: g.name, email: g.email ?? undefined, username: g.username, phone: g.phone ?? undefined, relationship: g.relationship as Guardian["relationship"], status: g.account_status })),
    learning: null,
    form: { ...serverForm(school, []), rulesFor: () => studentRules(school!, data?.class?.level ?? undefined) },
    update: async (v) => {
      await unwrap(api.PATCH("/v1/students/{student}", { ...call, body: studentBody(v) }));
      await refreshSchool(client, schoolId!);
    },
    invited: data?.account_status === "invited",
    signInEmail: data?.private?.email && data.account_status !== "disabled" ? sendSignInEmail(schoolId!, data.user_id, data.account_status === "invited") : null,
    transferOut: (data?.transfer_out as import("@/lib/api/transfers").ApiTransfer | null | undefined) ?? null,
    transferIn: (data?.transfer_in as import("@/lib/api/transfers").ApiTransfer | null | undefined) ?? null,
  };
}

// ------------------------------------------------------------------ moving to another class (spec section 22.5)

export interface ClassChange {
  /** The classes they could move to, those of the same level first. */
  options: ClassOption[];
  change: (toClassId: ID, opts: { movedOn?: string; reason?: string }) => Promise<void>;
}

export const useClassChange: (student: Student, current: StudentSource["cls"]) => ClassChange = usesApi("school") ? useApiClassChange : useDemoClassChange;

const others = (classes: ClassOption[], current: StudentSource["cls"]) =>
  classes.filter((c) => c.id !== current?.id).sort((a, b) => (a.level === current?.level ? 0 : 1) - (b.level === current?.level ? 0 : 1) || a.name.localeCompare(b.name));

function useDemoClassChange(student: Student, current: StudentSource["cls"]): ClassChange {
  const d = useSchoolData();
  return {
    options: others(d.classes.map((c) => ({ ...c, studentCount: d.placements.filter((p) => p.classId === c.id).length })), current),
    change: async (to, opts) => {
      const res = changeClass(student.id, d.sessionId!, to, opts);
      if (!res.ok) throw new Refused(res.error);
    },
  };
}

function useApiClassChange(student: Student, current: StudentSource["cls"]): ClassChange {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const classes = useApiClasses(schoolId, sessionId);
  return {
    options: others((classes.data ?? []).map((c) => classOption({ schoolId: schoolId!, sessionId: sessionId! }, c)), current),
    change: async (to, { movedOn, reason }) => {
      await unwrap(api.POST("/v1/students/{student}/class-change", { params: { path: { student: student.id } }, headers: scope(schoolId!, sessionId), body: { class_id: to, moved_on: movedOn ?? null, reason: reason?.trim() || null } }));
      await refreshSchool(client, schoolId!);
    },
  };
}

