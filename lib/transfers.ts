import { useStore } from "@/lib/store";
import { hashString, uid } from "@/lib/helpers";
import { makeActivationCode, normaliseCode } from "@/lib/activation";
import { classWindow, gradeLetter, studentPerformance } from "@/lib/queries";
import { schemeOfSchool } from "@/lib/grading";
import { nextStudentNumbers, studentRules } from "@/lib/students";
import { registerForClass, registeredCodes, userStatusAfterLeaving } from "@/lib/actions";
import type { Enrollment, GuardianLink, ID, PastEnrollment, Student, StudentTransfer, TranscriptSession } from "@/lib/types";

/**
 * Moving a student to another school (spec section 22.6). The sending school
 * releases them with a one-time transfer code and the receiving school enters it,
 * with the student's date of birth, to admit them. The student keeps one account
 * (sign-in, username, guardians); each school keeps its own student record, and
 * the sending school's stays there, read-only, with the work done there.
 */

export const TRANSFER_DAYS = 60;
export const TRANSFER_TRIES = 5;

const S = () => useStore.getState();
const today = () => new Date().toISOString().slice(0, 10);
const hashTransferCode = (code: string) => hashString(`transfer:${normaliseCode(code)}`).toString(36);
const nameOf = (st: Pick<Student, "firstName" | "lastName">) => `${st.firstName} ${st.lastName}`;

/** The transfer a student record is part of: as the record left behind, or as the one admitted. */
export const transferOf = (transfers: StudentTransfer[], st: Pick<Student, "transferOutId" | "transferInId">, side: "out" | "in") => transfers.find((t) => t.id === (side === "out" ? st.transferOutId : st.transferInId));

/** The student's results at this school, session by session, as the sending school shares them. */
export function buildTranscript(studentId: ID): TranscriptSession[] {
  const s = S();
  const student = s.students.find((x) => x.id === studentId);
  if (!student) return [];
  // In the sending school's grades, as it shows them.
  const scheme = schemeOfSchool(s, student.schoolId);
  const subjects = new Map(s.subjects.map((x) => [x.id, x]));
  const sessions = s.academicSessions
    .filter((x) => s.placements.some((p) => p.studentId === studentId && p.sessionId === x.id))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  return sessions.map((session) => {
    const year = s.academicYears.find((y) => y.id === session.academicYearId);
    const placement = s.placements.find((p) => p.studentId === studentId && p.sessionId === session.id);
    const enrollments = s.enrollments.filter((e) => e.studentId === studentId && e.sessionId === session.id);
    const past = s.pastEnrollments.filter((e) => e.studentId === studentId && e.sessionId === session.id);
    const regs: Enrollment[] = [...past, ...enrollments];
    const rows = regs.flatMap((e) => {
      const course = s.courses.find((c) => c.sessionId === session.id && c.classId === e.classId && c.subjectId === e.subjectId);
      const subject = subjects.get(e.subjectId);
      if (!subject) return [];
      const window = course ? classWindow(course, studentId, { enrollments, pastEnrollments: past }) : undefined;
      const perf = course ? studentPerformance(studentId, s.assessments.filter((a) => a.courseId === course.id && a.status !== "draft"), s.submissions, window) : null;
      const percent = perf?.overall ?? null;
      return [{ name: subject.name, percent: percent == null ? null : Math.round(percent), grade: percent == null ? undefined : gradeLetter(percent, scheme).letter }];
    });
    // A subject taken in two classes after a class change shows once, with the later class's result when it has one.
    const bySubject = new Map<string, TranscriptSession["subjects"][number]>();
    for (const r of rows) if (!bySubject.has(r.name) || r.percent != null) bySubject.set(r.name, r);
    const live = s.attendance.filter((a) => a.studentId === studentId && a.sessionId === session.id && a.kind === "live");
    return {
      session: `${year?.name ?? ""} ${session.name}`.trim(),
      className: s.classes.find((c) => c.id === placement?.classId)?.name ?? "—",
      subjects: [...bySubject.values()].sort((a, b) => a.name.localeCompare(b.name)),
      liveAttendance: live.length ? Math.round((live.filter((a) => a.status === "present" || a.status === "late").length / live.length) * 100) : null,
    };
  });
}

export interface TransferOutInput {
  transferredOn: string;
  /** A school on the platform: only it can use the code. */
  toSchoolId?: ID;
  /** Name of the receiving school when it isn't on the platform. */
  toSchoolName?: string;
  reason?: string;
  includeTranscript: boolean;
}

/**
 * Releases a student to another school. The record becomes Transferred and
 * read-only; the account can't sign in until the new school admits the student.
 * Work due from the transfer date no longer counts here. Returns the code, which
 * is shown once.
 */
export function transferOut(studentId: ID, input: TransferOutInput): { ok: true; code: string; transfer: StudentTransfer } | { ok: false; error: string } {
  const s = S();
  const student = s.students.find((x) => x.id === studentId);
  const user = student && s.users.find((u) => u.id === student.userId);
  if (!student || !user) return { ok: false, error: "Student not found." };
  if (student.status !== "active") return { ok: false, error: "Only current students can be transferred." };
  if (!input.transferredOn) return { ok: false, error: "Choose the transfer date." };
  if (input.transferredOn > today()) return { ok: false, error: "The transfer date can't be in the future. Record the transfer when the student leaves." };
  const toSchool = input.toSchoolId ? s.schools.find((x) => x.id === input.toSchoolId) : undefined;
  if (input.toSchoolId && (!toSchool || toSchool.id === student.schoolId)) return { ok: false, error: "Choose another school." };
  const toSchoolName = toSchool?.name ?? input.toSchoolName?.trim();
  if (!toSchoolName) return { ok: false, error: "Enter the school the student is moving to." };

  const active = s.academicSessions.find((x) => x.schoolId === student.schoolId && x.status === "active");
  const lastClass = s.classes.find((c) => c.id === s.placements.find((p) => p.studentId === studentId && p.sessionId === active?.id)?.classId);
  const code = makeActivationCode();
  const me = s.users.find((u) => u.id === s.userId);
  const transfer: StudentTransfer = {
    id: uid("trf"),
    userId: user.id,
    fromSchoolId: student.schoolId,
    fromStudentId: student.id,
    toSchoolId: toSchool?.id,
    toSchoolName,
    transferredOn: input.transferredOn,
    reason: input.reason?.trim() || undefined,
    lastClassName: lastClass?.name,
    codeHash: hashTransferCode(code),
    codeExpiresAt: new Date(Date.now() + TRANSFER_DAYS * 86_400_000).toISOString(),
    attempts: 0,
    status: "pending",
    transcript: input.includeTranscript ? buildTranscript(student.id) : undefined,
    previousUserStatus: user.status,
    createdAt: new Date().toISOString(),
    createdBy: me?.id ?? "system",
  };
  const userStatus = userStatusAfterLeaving(user.id, student.id, false);
  s.mutate((db) => ({
    studentTransfers: [...db.studentTransfers, transfer],
    students: db.students.map((x) => (x.id === student.id ? { ...x, status: "transferred" as const, transferredOn: input.transferredOn, transferOutId: transfer.id } : x)),
    users: db.users.map((u) => (u.id === user.id ? { ...u, status: userStatus } : u)),
    // Registrations in the running session stay as the record of what was done here, closed from the transfer date.
    enrollments: db.enrollments.map((e) => (e.studentId === student.id && e.sessionId === active?.id ? { ...e, until: input.transferredOn } : e)),
  }));
  s.audit({ schoolId: student.schoolId, action: "Student transferred out", target: `${nameOf(student)} → ${toSchoolName}${input.includeTranscript ? " · transcript shared" : ""}`, category: "user" });
  return { ok: true, code, transfer };
}

/** A new code for a pending transfer, e.g. when the slip is lost. The old code stops working. */
export function reissueTransferCode(transferId: ID): { ok: true; code: string } | { ok: false; error: string } {
  const s = S();
  const t = s.studentTransfers.find((x) => x.id === transferId);
  if (!t || t.status !== "pending") return { ok: false, error: "Only a transfer that hasn't been used can get a new code." };
  const code = makeActivationCode();
  s.update("studentTransfers", t.id, { codeHash: hashTransferCode(code), codeExpiresAt: new Date(Date.now() + TRANSFER_DAYS * 86_400_000).toISOString(), attempts: 0 });
  const st = s.students.find((x) => x.id === t.fromStudentId);
  s.audit({ schoolId: t.fromSchoolId, action: "Transfer code reissued", target: st ? nameOf(st) : "student", category: "user" });
  return { ok: true, code };
}

/** Undoes a transfer the new school hasn't used yet: the student is a current student here again. */
export function cancelTransfer(transferId: ID): { ok: true } | { ok: false; error: string } {
  const s = S();
  const t = s.studentTransfers.find((x) => x.id === transferId);
  if (!t || t.status !== "pending") return { ok: false, error: t?.status === "accepted" ? "The new school has already admitted this student." : "This transfer was already cancelled." };
  const student = s.students.find((x) => x.id === t.fromStudentId);
  if (!student) return { ok: false, error: "Student not found." };
  const me = s.users.find((u) => u.id === s.userId);
  s.mutate((db) => ({
    studentTransfers: db.studentTransfers.map((x) => (x.id === t.id ? { ...x, status: "cancelled" as const, cancelledAt: new Date().toISOString(), cancelledBy: me?.id ?? "system" } : x)),
    students: db.students.map((x) => (x.id === student.id ? { ...x, status: "active" as const, transferredOn: undefined, transferOutId: undefined } : x)),
    users: db.users.map((u) => (u.id === t.userId ? { ...u, status: t.previousUserStatus } : u)),
    enrollments: db.enrollments.map((e) => (e.studentId === student.id && e.until === t.transferredOn ? { ...e, until: undefined } : e)),
  }));
  s.audit({ schoolId: t.fromSchoolId, action: "Transfer cancelled", target: `${nameOf(student)} stays (was → ${t.toSchoolName})`, category: "user" });
  return { ok: true };
}

/**
 * Finds the transfer a code belongs to, for the receiving school. The date of birth
 * must match the student's; wrong ones count against the code, which locks after
 * TRANSFER_TRIES.
 */
export function findTransfer(code: string, dateOfBirth: string, schoolId: ID): { ok: true; transfer: StudentTransfer; student: Student } | { ok: false; error: string } {
  const s = S();
  if (normaliseCode(code).length !== 8) return { ok: false, error: "A transfer code has 8 letters and numbers, like ABCD-2345." };
  const hash = hashTransferCode(code);
  const t = s.studentTransfers.find((x) => x.codeHash === hash);
  if (!t) return { ok: false, error: "No transfer has that code. Check it against the transfer slip." };
  if (t.status === "accepted") return { ok: false, error: "This code has already been used." };
  if (t.status === "cancelled") return { ok: false, error: "The sending school cancelled this transfer." };
  if (t.attempts >= TRANSFER_TRIES) return { ok: false, error: "This code is locked after too many wrong dates of birth. Ask the sending school for a new code." };
  if (Date.parse(t.codeExpiresAt) < Date.now()) return { ok: false, error: "This code has expired. Ask the sending school for a new code." };
  if (t.fromSchoolId === schoolId) return { ok: false, error: "This student is transferring out of your school. Cancel the transfer on their record instead." };
  if (t.toSchoolId && t.toSchoolId !== schoolId) return { ok: false, error: "This code was issued for another school." };
  const student = s.students.find((x) => x.id === t.fromStudentId);
  if (!student) return { ok: false, error: "The student's record could not be found." };
  if (student.dateOfBirth !== dateOfBirth) {
    s.update("studentTransfers", t.id, { attempts: t.attempts + 1 });
    const left = TRANSFER_TRIES - t.attempts - 1;
    return { ok: false, error: left > 1 ? `The date of birth doesn't match. ${left} tries left.` : left === 1 ? "The date of birth doesn't match. 1 try left." : "The date of birth doesn't match, so the code is now locked. Ask the sending school for a new code." };
  }
  return { ok: true, transfer: t, student };
}

/**
 * Admits a transferred student at the receiving school: a student record of its
 * own for the same account, a class place from `startDate`, the class's core
 * subjects and the electives the student took before, and their guardians.
 */
export function acceptTransfer(input: { transferId: ID; schoolId: ID; classId: ID; startDate: string }): { ok: true; student: Student } | { ok: false; error: string } {
  const s = S();
  const t = s.studentTransfers.find((x) => x.id === input.transferId);
  if (!t || t.status !== "pending") return { ok: false, error: "This transfer can no longer be used." };
  if (t.toSchoolId && t.toSchoolId !== input.schoolId) return { ok: false, error: "This code was issued for another school." };
  const school = s.schools.find((x) => x.id === input.schoolId);
  const cls = s.classes.find((c) => c.id === input.classId && c.schoolId === input.schoolId);
  const session = cls && s.academicSessions.find((x) => x.id === cls.sessionId);
  const old = s.students.find((x) => x.id === t.fromStudentId);
  const user = s.users.find((u) => u.id === t.userId);
  if (!school || !old || !user) return { ok: false, error: "The student's record could not be found." };
  if (!cls || !session || session.status === "closed") return { ok: false, error: "Choose a class in a session that isn't closed." };
  if (!input.startDate) return { ok: false, error: "Choose the student's first day." };
  if (input.startDate > session.endDate) return { ok: false, error: "That day is after this session ends. To admit them into the next one, view it from Academic → Academic Sessions first." };
  if (input.startDate < session.startDate) return { ok: false, error: "That day is before this session starts." };
  // A student who studies here already, e.g. in Vacation Classes, has nothing to transfer.
  if (s.students.some((x) => x.userId === user.id && x.schoolId === school.id && x.status === "active")) return { ok: false, error: "This student is already a current student at your school." };

  const now = new Date().toISOString();
  const me = s.users.find((u) => u.id === s.userId);
  const rules = studentRules(school, cls.level);
  const started = input.startDate > session.startDate;
  // Electives follow the student: the subjects of their last session at the sending school.
  const lastSession = s.academicSessions
    .filter((x) => x.schoolId === t.fromSchoolId && s.placements.some((p) => p.studentId === old.id && p.sessionId === x.id))
    .sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
  const codes = lastSession ? registeredCodes(old.id, lastSession.id) : new Set<string>();
  // The index number is unique on the platform, so it moves to the new record.
  const indexNumber = rules.indexNumber ? old.indexNumber : undefined;

  // Back at a school the student left before: that record comes back rather than a second one.
  const returning = s.students.find((x) => x.userId === user.id && x.schoolId === school.id);
  const record: Student = returning
    ? { ...returning, status: "active", transferredOn: undefined, transferOutId: undefined, transferInId: t.id, indexNumber: indexNumber ?? returning.indexNumber }
    : {
        id: uid("stu"),
        userId: user.id,
        schoolId: school.id,
        studentNumber: nextStudentNumbers(school, s.students.filter((x) => x.schoolId === school.id), [old.admissionYear ?? new Date().getFullYear()])[0]!,
        firstName: old.firstName,
        lastName: old.lastName,
        gender: old.gender,
        dateOfBirth: old.dateOfBirth,
        guardianName: old.guardianName,
        guardianPhone: old.guardianPhone,
        jhsIndexNumber: old.jhsIndexNumber,
        admissionYear: old.admissionYear,
        indexNumber,
        status: "active",
        transferInId: t.id,
        createdAt: now,
      };

  // A returning student's earlier place in this session closes where it was; the new class starts now.
  const earlier = returning ? s.placements.find((p) => p.studentId === record.id && p.sessionId === session.id) : undefined;
  const earlierRegs = earlier ? s.enrollments.filter((e) => e.studentId === record.id && e.sessionId === session.id) : [];
  const keptRegs: PastEnrollment[] = earlierRegs.map((e) => ({ ...e, until: e.until ?? input.startDate, moveId: t.id }));
  const fresh = registerForClass(school.id, session.id, record.id, cls.id, codes, started ? input.startDate : undefined);
  const links: GuardianLink[] = s.guardianLinks
    .filter((l) => l.studentId === old.id && !s.guardianLinks.some((x) => x.studentId === record.id && x.guardianUserId === l.guardianUserId))
    .map((l) => ({ id: uid("gdl"), schoolId: school.id, guardianUserId: l.guardianUserId, studentId: record.id, relationship: l.relationship, createdAt: now }));
  // Places the sending school had already made for a session that hasn't started go: the student won't be there.
  const upcoming = new Set(s.academicSessions.filter((x) => x.schoolId === t.fromSchoolId && x.status === "upcoming").map((x) => x.id));
  const earlierIds = new Set(earlierRegs.map((e) => e.id));

  if (!returning) s.insert("students", record);
  s.mutate((db) => ({
    students: db.students.map((x) => (x.id === record.id && returning ? record : x.id === old.id && indexNumber ? { ...x, indexNumber: undefined } : x)),
    users: db.users.map((u) => (u.id === user.id ? { ...u, schoolId: school.id, status: t.previousUserStatus === "invited" ? "invited" : "active" } : u)),
    placements: [
      ...db.placements.filter((p) => !(p.studentId === old.id && upcoming.has(p.sessionId)) && p.id !== earlier?.id),
      { id: earlier?.id ?? uid("plc"), schoolId: school.id, sessionId: session.id, studentId: record.id, classId: cls.id },
    ],
    enrollments: [...db.enrollments.filter((e) => !(e.studentId === old.id && upcoming.has(e.sessionId)) && !earlierIds.has(e.id)), ...fresh],
    pastEnrollments: keptRegs.length ? [...db.pastEnrollments, ...keptRegs] : db.pastEnrollments,
    guardianLinks: [...db.guardianLinks, ...links],
    studentTransfers: db.studentTransfers.map((x) => (x.id === t.id ? { ...x, status: "accepted" as const, toSchoolId: school.id, toSchoolName: school.name, acceptedAt: now, acceptedBy: me?.id ?? "system", toStudentId: record.id } : x)),
  }));

  const admitted = S().students.find((x) => x.id === record.id) ?? record;
  s.notify({ userId: user.id, schoolId: school.id, kind: "system", title: `Welcome to ${school.name}`, body: `You're in ${cls.name}. Your account, password and messages are the same; your subjects and timetable are your new school's.`, href: "/student/dashboard" });
  for (const l of links) s.notify({ userId: l.guardianUserId, schoolId: school.id, kind: "system", title: `${old.firstName} has joined ${school.name}`, body: `${nameOf(old)} is now in ${cls.name}. You can follow their work there.`, href: "/parent/dashboard" });
  s.audit({ schoolId: school.id, action: "Transfer student admitted", target: `${nameOf(old)} from ${s.schools.find((x) => x.id === t.fromSchoolId)?.name ?? "another school"} → ${cls.name}`, category: "user" });
  s.audit({ schoolId: t.fromSchoolId, action: "Transfer completed", target: `${nameOf(old)} admitted at ${school.name}`, category: "user" });
  return { ok: true, student: admitted };
}
