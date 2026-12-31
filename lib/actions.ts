"use client";

import { joinName, nameFields, type NameParts } from "@/lib/names";
import { useStore } from "@/lib/store";
import { uid } from "@/lib/helpers";
import { AVATAR_COLORS } from "@/lib/helpers";
import { autoMark } from "@/lib/queries";
import { isAutoMarked } from "@/lib/questions";
import { generatedStaffId, nextStaffSeq } from "@/lib/staff-id";
import { indexNumberOf, nextStudentNumbers, studentByNumber, studentRules } from "@/lib/students";
import { couldLinkVacation, findVacationAccounts, joinedAccounts, unclaimedVacationRecords } from "@/lib/vacation-link";
import { DEMO_PASSWORD } from "@/lib/data/seed";
import { ACTIVATION_DAYS, RESET_HOURS, activationCodeOf, checkActivationCode, hashActivationCode, makeActivationCode, newPasswordProblem, type ActivationCheck } from "@/lib/activation";
import { pageHasContent } from "@/lib/board";
import type {
  AcademicSession,
  ActivationCode,
  AppNotification,
  Assessment,
  AttendanceRecord,
  CatalogueProgramme,
  ClassMove,
  ClassPlacement,
  Enrollment,
  CatalogueSubject,
  Course,
  Gender,
  GuardianRelationship,
  ID,
  BoardPage,
  FlipChart,
  LiveControls,
  LiveSession,
  ProgressionModel,
  PromotionRun,
  PromotionStudentOutcome,
  Recording,
  School,
  SchoolClass,
  SessionType,
  SmsMessage,
  Student,
  Submission,
  Teacher,
  TutorChat,
  User,
} from "@/lib/types";
import { SAMPLE_VIDEO_URL } from "@/lib/data/content-library";
import { countryById, countryIdOf } from "@/lib/data/geography";
import { assignSchoolUsernames, isValidWaec, needsSchoolUsername, resolveSignIn } from "@/lib/usernames";
import { completing } from "@/lib/session-lock";
import { settled } from "@/lib/teaching-groups";
import { categoryOfLevel, defaultLadder, ladderAfterChange, needsClass, progressionOf, subjectsToEnrol, type PlannedStudent } from "@/lib/promotion";
import { subjectCode } from "@/lib/mooc";
import { lockedForSchool } from "@/lib/school-profile";
import { countryScopeOf, OutsideCountryError } from "@/lib/country-scope";
import { parentAccessDefault } from "@/lib/school-meta";
import { schemeProblem, tidyScheme, type GradingScheme } from "@/lib/grading";
import { tutorEngine } from "@/lib/tutor";
import { isAssessmentItem } from "@/lib/assessment-items";
import type { TutorConfidence, TutorContext, TutorGoal, TutorStyle, TutorTurn } from "@/lib/tutor/types";
import { errorText } from "@/lib/errors";

/**
 * Composite operations — each maps to one future Laravel endpoint. They keep
 * multi-record workflows (onboarding, imports, ending a live class) atomic and
 * make sure every change writes an audit entry (spec section 50) and notification
 * (spec section 41).
 */
const S = () => useStore.getState();
const color = () => AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]!;

/**
 * A class that was already running when its academic session closed still
 * finishes normally — host controls, ending it, attendance and the recording
 * (spec section 6.5). Anything else in a closed session is refused by the store.
 */
function forRunningClass<T>(liveId: ID, fn: () => T, also: LiveSession["status"][] = []): T {
  const status = S().liveSessions.find((l) => l.id === liveId)?.status;
  return status === "live" || (status && also.includes(status)) ? completing(fn) : fn();
}

// ------------------------------------------------------------------ country administrators (spec section 9.2)

/** The country the signed-in user is limited to, or null for platform-wide reach. */
export function myCountryScope(): ID | null {
  const s = S();
  return countryScopeOf(s.users.find((u) => u.id === s.userId));
}

/** Country administrators act only in their own country; the pages already hide the rest, this refuses it too. */
function requireCountry(countryId: ID) {
  const mine = myCountryScope();
  if (mine && mine !== countryId) throw new OutsideCountryError();
}

function requireSchoolInCountry(school: School) {
  requireCountry(countryIdOf(school));
}

/** Paid and platform-wide switches stay with the platform administrator. */
export function requirePlatformWide() {
  if (myCountryScope()) throw new Error("Only the platform administrator can change this.");
}

export function sessionNames(type: SessionType): string[] {
  return type === "semester" ? ["Semester 1", "Semester 2"] : ["Term 1", "Term 2", "Term 3"];
}

// ------------------------------------------------------------------ schools

export interface OnboardInput {
  /** Includes `parentAccess`, chosen by the Super Administrator (spec section 22.3). */
  school: Omit<School, "id" | "status" | "dateOnboarded" | "logoColor" | "stats" | "sessionStructure">;
  admin: NameParts & { email: string; phone?: string };
  year: { name: string; startDate: string; endDate: string; structure: SessionType };
  sessions: { name: string; startDate: string; endDate: string }[];
  activeIndex: number;
  activate: boolean;
}

/** Spec section 61 onboarding: school → admin → academic year → sessions → activate. */
export function onboardSchool(input: OnboardInput): School {
  requireCountry(countryIdOf(input.school));
  const id = uid("sch");
  const school: School = {
    ...input.school,
    // A country administrator can't choose parent access: the school takes its level's default (spec section 22.3).
    parentAccess: myCountryScope() ? parentAccessDefault(input.school.categories) : input.school.parentAccess,
    id,
    status: input.activate ? "active" : "pending",
    dateOnboarded: new Date().toISOString(),
    logoColor: color(),
    sessionStructure: input.year.structure,
    // The categories' ladder and progression; the school and the platform can change them later (spec section 22.4).
    levels: input.school.levels ?? defaultLadder(input.school.categories).levels,
    progressionModel: input.school.progressionModel ?? progressionOf(input.school),
    stats: { students: 0, teachers: 0, activeStudents: 0, activeTeachers: 0, liveClasses: 0, assignments: 0, quizzes: 0, engagement: 0 },
  };
  const admin: User = { id: uid("usr"), ...nameFields(input.admin), email: input.admin.email, phone: input.admin.phone, roleId: "role_school_admin", schoolId: id, status: "invited", avatarColor: color() };
  const yearId = uid("ay");
  const s = S();
  s.insert("schools", school);
  s.insert("users", admin);
  s.insert("academicYears", { id: yearId, schoolId: id, name: input.year.name, startDate: input.year.startDate, endDate: input.year.endDate });
  s.insertMany(
    "academicSessions",
    input.sessions.map((x, i) => ({ id: uid("ses"), schoolId: id, academicYearId: yearId, type: input.year.structure, name: x.name, startDate: x.startDate, endDate: x.endDate, status: i === input.activeIndex ? "active" : i < input.activeIndex ? "closed" : "upcoming" }) as AcademicSession),
  );
  s.audit({ schoolId: id, action: "Admin created school", target: school.name, category: "school" });
  s.audit({ schoolId: id, action: "School administrator created", target: `${admin.name} (${admin.email})`, category: "user" });
  if (school.parentAccess) s.audit({ schoolId: id, action: "Parent access turned on", target: school.name, category: "school" });
  s.audit({ schoolId: id, action: "Academic year configured", target: `${input.year.name} · ${input.sessions.length} ${input.year.structure === "semester" ? "semesters" : "terms"}`, category: "academic" });
  if (input.activate) s.audit({ schoolId: id, action: "School activated", target: school.name, category: "school" });
  s.notify({ userId: admin.id, schoolId: id, kind: "system", title: `Welcome to ${s.settings.platformName}`, body: `Your school ${school.name} has been set up. Start with the setup guide.`, href: "/school/setup" });
  return school;
}

/** Saves a school's profile form. New categories bring their year groups with them (spec section 22.4). */
export function updateSchoolProfile(schoolId: ID, v: Pick<School, "name" | "shortName" | "categories" | "ownership" | "waecCode" | "emisCode" | "regionId" | "districtId" | "address" | "phone" | "email" | "countryId" | "website" | "examNumberName" | "smsName">, action: string, target = v.name) {
  const s = S();
  const school = s.schools.find((x) => x.id === schoolId);
  if (!school) return;
  requireSchoolInCountry(school);
  requireCountry(v.countryId ?? countryIdOf(school));
  const patch: Partial<School> = { ...v, shortName: v.shortName.trim(), website: v.website || undefined, smsName: v.smsName?.trim() || undefined, examNumberName: v.examNumberName?.trim() || undefined };
  if (v.categories.join() !== school.categories.join()) {
    const open = new Set(s.academicSessions.filter((x) => x.schoolId === schoolId && x.status !== "closed").map((x) => x.id));
    const ladder = ladderAfterChange(school, v.categories, [...new Set(s.classes.filter((c) => open.has(c.sessionId)).map((c) => c.level))]);
    patch.levels = ladder.levels;
  }
  s.update("schools", schoolId, patch);
  s.audit({ schoolId, action, target, category: "school" });
}

/** What a country's Vacation Classes call the junior high exam number; empty goes back to the usual name (spec section 22.1). */
export function setExamNumberName(schoolId: ID, name: string) {
  const s = S();
  s.update("schools", schoolId, { examNumberName: name.trim() || undefined });
  s.audit({ schoolId, action: "Exam number name changed", target: name.trim() || "Usual name", category: "school" });
}

/**
 * A school administrator saving their own profile: the official details the platform
 * administrator set (lockedForSchool) are kept as they are, whatever the form sent.
 */
export function updateOwnSchoolProfile(schoolId: ID, v: Parameters<typeof updateSchoolProfile>[1], action: string, target?: string) {
  const school = S().schools.find((x) => x.id === schoolId);
  if (!school) return;
  const kept = Object.fromEntries([...lockedForSchool(school)].map((k) => [k, school[k]]));
  updateSchoolProfile(schoolId, { ...v, ...kept }, action, target);
}

// ------------------------------------------------------------------ parents & guardians (spec section 22.3)

/** Super Administrator only: whether parents of this school's students may sign in. Existing parent accounts are kept either way. */
export function setParentAccess(schoolId: ID, on: boolean) {
  const s = S();
  const school = s.schools.find((x) => x.id === schoolId);
  if (!school) return;
  requirePlatformWide();
  s.update("schools", schoolId, { parentAccess: on });
  s.audit({ schoolId, action: on ? "Parent access turned on" : "Parent access turned off", target: school.name, category: "school" });
}

// ------------------------------------------------------------------ Katon AI Tutor (spec section 30.3)

/** Super Administrator only: whether the school's students have Katon AI Tutor. Their chats are kept either way. */
export function setAiTutor(schoolId: ID, on: boolean) {
  const s = S();
  const school = s.schools.find((x) => x.id === schoolId);
  if (!school) return;
  requirePlatformWide();
  s.update("schools", schoolId, { aiTutor: on });
  s.audit({ schoolId, action: on ? "Katon AI Tutor turned on" : "Katon AI Tutor turned off", target: school.name, category: "school" });
}

/**
 * What a student tells Katon AI Tutor before it starts (spec section 30.3.1): how they
 * like things explained and what they want help with (kept for every subject), and
 * how they feel about this subject and what they find hard (kept on its chat).
 */
export function saveTutorIntake(input: { schoolId: ID; sessionId: ID; studentId: ID; courseId: ID; style: TutorStyle; goal: TutorGoal; confidence: TutorConfidence; struggles?: string }): TutorChat {
  const s = S();
  const now = new Date().toISOString();
  const profile = s.tutorProfiles.find((p) => p.studentId === input.studentId);
  if (profile) s.update("tutorProfiles", profile.id, { style: input.style, goal: input.goal, updatedAt: now });
  else s.insert("tutorProfiles", { id: uid("tpf"), schoolId: input.schoolId, studentId: input.studentId, style: input.style, goal: input.goal, createdAt: now, updatedAt: now });
  const subject = { confidence: input.confidence, struggles: input.struggles?.trim().slice(0, 300) || undefined, updatedAt: now };
  const chat = s.tutorChats.find((c) => c.studentId === input.studentId && c.courseId === input.courseId);
  if (chat) {
    s.update("tutorChats", chat.id, subject);
    return { ...chat, ...subject };
  }
  const created: TutorChat = { id: uid("tch"), schoolId: input.schoolId, sessionId: input.sessionId, studentId: input.studentId, courseId: input.courseId, createdAt: now, ...subject };
  s.insert("tutorChats", created);
  return created;
}

/**
 * Sends a student's message to the tutor and keeps both sides of the exchange. With
 * `opening`, there is no student message: the tutor starts the chat from what it knows.
 * The context comes from buildTutorContext, which leaves out the answers to open work.
 */
export async function askTutor(input: { schoolId: ID; sessionId: ID; studentId: ID; context: TutorContext; message: string; opening?: boolean }): Promise<{ ok: true } | { ok: false; error: string }> {
  const s = S();
  const text = input.message.trim();
  if (!text && !input.opening) return { ok: false, error: "Type a question first." };
  if (!s.schools.find((x) => x.id === input.schoolId)?.aiTutor) return { ok: false, error: "Katon AI Tutor isn't turned on for your school." };
  const now = new Date().toISOString();
  let chat = s.tutorChats.find((c) => c.studentId === input.studentId && c.courseId === input.context.courseId);
  if (!chat) {
    chat = { id: uid("tch"), schoolId: input.schoolId, sessionId: input.sessionId, studentId: input.studentId, courseId: input.context.courseId, createdAt: now, updatedAt: now };
    s.insert("tutorChats", chat);
  }
  const chatId = chat.id;
  const history: TutorTurn[] = S()
    .tutorMessages.filter((m) => m.chatId === chatId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-20)
    .map((m) => ({ role: m.role, text: m.text, kind: m.kind as TutorTurn["kind"] }));
  if (!input.opening) S().insert("tutorMessages", { id: uid("tmsg"), chatId, role: "student", text, createdAt: now });
  try {
    const reply = await tutorEngine.reply({ context: input.context, history, message: text });
    S().insert("tutorMessages", { id: uid("tmsg"), chatId, role: "tutor", text: reply.text, kind: reply.kind, refs: reply.refs, engine: reply.engine, createdAt: new Date().toISOString() });
    S().update("tutorChats", chatId, { updatedAt: new Date().toISOString() });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errorText(e, "The tutor couldn't answer just now. Try again.") };
  }
}

/** Starts a subject's chat afresh: its messages are deleted; what the student told the tutor is kept. */
export function clearTutorChat(chatId: ID) {
  const s = S();
  s.removeWhere("tutorMessages", (m) => m.chatId === chatId);
  s.update("tutorChats", chatId, { updatedAt: new Date().toISOString() });
}

export const RELATIONSHIP_LABEL: Record<GuardianRelationship, string> = { mother: "Mother", father: "Father", guardian: "Guardian", other: "Other" };

/**
 * Links a parent to a student. An existing parent account with the same email is reused,
 * so one parent follows all their children with a single sign-in.
 */
export function addGuardian(studentId: ID, input: NameParts & { email?: string; phone?: string; relationship: GuardianRelationship }): { ok: true; invited: boolean; linkId: ID } | { ok: false; error: string } {
  const s = S();
  const student = s.students.find((x) => x.id === studentId);
  if (!student) return { ok: false, error: "Student not found" };
  const school = s.schools.find((x) => x.id === student.schoolId);
  if (!school?.parentAccess) return { ok: false, error: "Parent access isn't turned on for this school" };
  const email = input.email?.trim().toLowerCase() || undefined;
  // Without an email, the same name and phone at this school is the same parent.
  let user = email ? s.users.find((u) => u.email?.toLowerCase() === email) : s.users.find((u) => u.roleId === "role_guardian" && u.schoolId === student.schoolId && sameParent(u, joinName(input), input.phone));
  if (user && (user.roleId !== "role_guardian" || user.schoolId !== student.schoolId)) return { ok: false, error: "That email already belongs to another account. Use the parent's own email." };
  const invited = !user;
  if (!user) {
    user = { id: uid("usr"), ...nameFields(input), email, phone: input.phone?.trim() || undefined, roleId: "role_guardian", schoolId: student.schoolId, status: "invited", avatarColor: color() };
    s.insert("users", user);
  }
  if (s.guardianLinks.some((l) => l.guardianUserId === user!.id && l.studentId === studentId)) return { ok: false, error: "This parent is already linked to the student" };
  const linkId = uid("gdl");
  s.insert("guardianLinks", { id: linkId, schoolId: student.schoolId, guardianUserId: user.id, studentId, relationship: input.relationship, createdAt: new Date().toISOString() });
  // The contact on the student's record follows the first parent added.
  if (!s.guardianLinks.some((l) => l.studentId === studentId && l.guardianUserId !== user!.id)) s.update("students", studentId, { guardianName: user.name, guardianPhone: user.phone ?? student.guardianPhone });
  s.audit({ schoolId: student.schoolId, action: "Parent linked", target: `${user.name} → ${student.firstName} ${student.lastName}`, category: "user" });
  s.notify({ userId: user.id, schoolId: student.schoolId, kind: "system", title: `You can now follow ${student.firstName}`, body: `${school.name} added you as ${student.firstName} ${student.lastName}'s ${RELATIONSHIP_LABEL[input.relationship].toLowerCase()}.`, href: `/parent/children/${studentId}` });
  return { ok: true, invited, linkId };
}

/** The same person as an account already there: the same name in any order or capitals, and the same phone. */
function sameParent(user: User, name: string, phone: string | undefined): boolean {
  const words = (x: string) => x.toLowerCase().split(/\s+/).filter(Boolean).sort().join(" ");
  const digits = (x: string | undefined) => (x ?? "").replace(/\D/g, "").slice(-9);
  return digits(phone).length === 9 && digits(user.phone) === digits(phone) && words(user.name) === words(name);
}

/** Unlinks a parent from one student. A parent account left with no children is disabled rather than deleted. */
export function removeGuardianLink(linkId: ID) {
  const s = S();
  const link = s.guardianLinks.find((l) => l.id === linkId);
  if (!link) return;
  const user = s.users.find((u) => u.id === link.guardianUserId);
  const student = s.students.find((x) => x.id === link.studentId);
  s.remove("guardianLinks", linkId);
  if (user && !s.guardianLinks.some((l) => l.guardianUserId === user.id && l.id !== linkId)) s.update("users", user.id, { status: "disabled" });
  s.audit({ schoolId: link.schoolId, action: "Parent unlinked", target: `${user?.name ?? "Parent"} → ${student ? `${student.firstName} ${student.lastName}` : "student"}`, category: "user" });
}

export function setSchoolStatus(schoolId: ID, status: School["status"]) {
  const s = S();
  const school = s.schools.find((x) => x.id === schoolId);
  if (!school) return;
  requireSchoolInCountry(school);
  // Archiving takes a school off the platform for good; that stays with the platform administrator.
  if (status === "archived") requirePlatformWide();
  s.update("schools", schoolId, { status });
  const verb = { active: "School activated", suspended: "School suspended", archived: "School archived", pending: "School set to pending" }[status];
  s.audit({ schoolId, action: verb, target: school.name, category: "school" });
}

// ------------------------------------------------------------------ academic sessions

export function createAcademicYear(schoolId: ID, input: { name: string; startDate: string; endDate: string; type: SessionType; sessions: { name: string; startDate: string; endDate: string }[] }) {
  const s = S();
  const yearId = uid("ay");
  s.insert("academicYears", { id: yearId, schoolId, name: input.name, startDate: input.startDate, endDate: input.endDate });
  s.insertMany(
    "academicSessions",
    input.sessions.map((x) => ({ id: uid("ses"), schoolId, academicYearId: yearId, type: input.type, name: x.name, startDate: x.startDate, endDate: x.endDate, status: "upcoming" }) as AcademicSession),
  );
  // The newest year's structure is the school's from now on: moving from terms to semesters, or back.
  const school = s.schools.find((x) => x.id === schoolId);
  if (school && school.kind !== "vacation" && input.type !== "vacation" && school.sessionStructure !== input.type) s.update("schools", schoolId, { sessionStructure: input.type });
  s.audit({ schoolId, action: "Academic year created", target: input.name, category: "academic" });
  return yearId;
}

/** Only one session is active per school (spec section 6.4); the previous active one closes. */
export function activateSession(sessionId: ID) {
  const s = S();
  const target = s.academicSessions.find((x) => x.id === sessionId);
  // A closed session stays closed: reopening it would make its records editable again (spec section 6.5).
  if (!target || target.status === "closed") return;
  s.mutate((db) => ({
    academicSessions: db.academicSessions.map((x) =>
      x.schoolId !== target.schoolId ? x : x.id === sessionId ? { ...x, status: "active" } : x.status === "active" ? { ...x, status: "closed" } : x,
    ),
  }));
  s.setSession(target.schoolId, sessionId);
  const year = s.academicYears.find((y) => y.id === target.academicYearId);
  s.audit({ schoolId: target.schoolId, action: "Academic session activated", target: `${year?.name} — ${target.name}`, category: "academic" });
}

/**
 * Copies programmes, classes and subjects from one session into another so a
 * school doesn't rebuild its structure every semester. Records get new IDs, so
 * the two sessions stay isolated (spec section 7).
 *
 * Within one academic year students can be carried forward too (spec section 6.6):
 * each active student keeps their class and subjects. Moving into a new year is
 * promotion instead (spec section 22.4), so students are never carried across years.
 */
export function copyStructure(fromSessionId: ID, toSessionId: ID, opts: { carryStudents?: boolean } = {}) {
  const s = S();
  const progMap = new Map<ID, ID>();
  const programmes = s.programmes.filter((p) => p.sessionId === fromSessionId).map((p) => {
    const id = uid("prg");
    progMap.set(p.id, id);
    return { ...p, id, sessionId: toSessionId };
  });
  const classMap = new Map<ID, ID>();
  const classes = s.classes.filter((c) => c.sessionId === fromSessionId).map((c) => {
    const id = uid("cls");
    classMap.set(c.id, id);
    return { ...c, id, sessionId: toSessionId, programmeId: progMap.get(c.programmeId) ?? c.programmeId, programmeIds: c.programmeIds?.map((p) => progMap.get(p) ?? p) };
  });
  const subjMap = new Map<ID, ID>();
  const subjects = s.subjects.filter((x) => x.sessionId === fromSessionId).map((x) => {
    const id = uid("sub");
    subjMap.set(x.id, id);
    return { ...x, id, sessionId: toSessionId, programmeId: x.programmeId ? progMap.get(x.programmeId) : undefined };
  });
  const assignments = s.teachingAssignments.filter((t) => t.sessionId === fromSessionId).map((t) => ({ ...t, id: uid("ta"), sessionId: toSessionId, classId: classMap.get(t.classId)!, subjectId: subjMap.get(t.subjectId)! }));
  const from = s.academicSessions.find((x) => x.id === fromSessionId);
  const target = s.academicSessions.find((x) => x.id === toSessionId);
  const carry = !!opts.carryStudents && !!from && !!target && from.academicYearId === target.academicYearId;
  const active = new Set(s.students.filter((x) => x.status === "active").map((x) => x.id));
  const placements = carry
    ? s.placements.filter((p) => p.sessionId === fromSessionId && active.has(p.studentId) && classMap.has(p.classId)).map((p) => ({ ...p, id: uid("plc"), sessionId: toSessionId, classId: classMap.get(p.classId)! }))
    : [];
  const enrollments = carry
    ? s.enrollments
        .filter((e) => e.sessionId === fromSessionId && active.has(e.studentId) && classMap.has(e.classId) && subjMap.has(e.subjectId))
        .map((e) => ({ ...e, id: uid("enr"), sessionId: toSessionId, classId: classMap.get(e.classId)!, subjectId: subjMap.get(e.subjectId)!, enrolledAt: `${target!.startDate}T08:00:00.000Z` }))
    : [];
  s.insertMany("programmes", programmes);
  s.insertMany("classes", classes);
  s.insertMany("subjects", subjects);
  s.insertMany("teachingAssignments", assignments);
  if (placements.length) s.insertMany("placements", placements);
  if (enrollments.length) s.insertMany("enrollments", enrollments);
  for (const t of assignments) ensureCourse(t.schoolId, t.sessionId, t.subjectId, t.classId, t.teacherId);
  s.audit({ schoolId: target?.schoolId ?? null, action: "Academic structure copied", target: `${programmes.length} programmes, ${classes.length} classes, ${subjects.length} subjects`, category: "academic" });
  if (placements.length) s.audit({ schoolId: target?.schoolId ?? null, action: "Students carried forward", target: `${placements.length} students → ${target?.name}`, category: "academic" });
  return { programmes: programmes.length, classes: classes.length, subjects: subjects.length, students: placements.length };
}

// ------------------------------------------------------------------ promotion & graduation (spec section 22.4)

export interface GraduationDetails {
  graduatedOn: string;
  cohortLabel: string;
  /** Absent: graduates can't sign in once they graduate. */
  alumniAccessUntil?: string;
}

/** Changes many students and their accounts in one store write (a write per student saves the whole database each time). */
function patchPeople(students: Map<ID, Partial<Student>>, users: Map<ID, Partial<User>>) {
  if (students.size === 0 && users.size === 0) return;
  S().mutate((db) => ({
    students: db.students.map((x) => (students.has(x.id) ? { ...x, ...students.get(x.id) } : x)),
    users: db.users.map((x) => (users.has(x.id) ? { ...x, ...users.get(x.id) } : x)),
  }));
}

/** A student leaving the school keeps their sign-in only for alumni access, or while they still study elsewhere (e.g. Vacation Classes). */
export function userStatusAfterLeaving(userId: ID, studentId: ID, keepAccess: boolean): User["status"] {
  const s = S();
  const user = s.users.find((u) => u.id === userId);
  if (!user) return "disabled";
  if (keepAccess) return user.status === "disabled" ? "active" : user.status;
  const elsewhere = s.students.some((x) => x.userId === userId && x.id !== studentId && x.status === "active");
  return elsewhere ? user.status : "disabled";
}

/**
 * Applies a promotion plan: class places and subject registrations in the target
 * session, graduation and leaving on the student records. The source session is
 * only read, so a closed one can be promoted from.
 */
export function applyPromotion(input: { schoolId: ID; fromSessionId: ID; toSessionId: ID; rows: PlannedStudent[]; graduation: GraduationDetails }): { ok: true; run: PromotionRun } | { ok: false; error: string } {
  const s = S();
  const target = s.academicSessions.find((x) => x.id === input.toSessionId);
  if (!target || target.status !== "upcoming") return { ok: false, error: "Students can only be promoted into an upcoming session." };
  const yearSessions = new Set(s.academicSessions.filter((x) => x.academicYearId === target.academicYearId).map((x) => x.id));
  if (s.promotionRuns.some((r) => yearSessions.has(r.toSessionId) && r.status === "applied")) return { ok: false, error: "Students have already been promoted into this academic year. Undo that promotion first." };
  if (input.rows.some((r) => needsClass(r.outcome) && !r.toClassId)) return { ok: false, error: "Choose a class for every student who is promoted or repeats." };
  const me = s.users.find((u) => u.id === s.userId);

  const outcomes: PromotionStudentOutcome[] = [];
  const placements: ClassPlacement[] = [];
  const enrollments: Enrollment[] = [];
  const studentPatches: { id: ID; patch: Partial<Student> }[] = [];
  const userPatches: { id: ID; status: User["status"] }[] = [];
  const targetSubjects = new Map(s.subjects.filter((x) => x.sessionId === input.toSessionId).map((x) => [x.id, x]));
  const subjectById = new Map(s.subjects.map((x) => [x.id, x]));
  const previousCodes = (studentId: ID) =>
    new Set(
      s.enrollments
        .filter((e) => e.sessionId === input.fromSessionId && e.studentId === studentId)
        .flatMap((e) => {
          const subject = subjectById.get(e.subjectId);
          return subject ? [subjectCode(subject)] : [];
        }),
    );

  for (const row of input.rows) {
    const student = s.students.find((x) => x.id === row.studentId);
    const user = student && s.users.find((u) => u.id === student.userId);
    if (!student || !user) continue;
    outcomes.push({ studentId: row.studentId, fromClassId: row.fromClassId, outcome: row.outcome, toClassId: needsClass(row.outcome) ? row.toClassId : undefined, previousStatus: student.status, previousUserStatus: user.status });
    if (needsClass(row.outcome)) {
      const classId = row.toClassId!;
      placements.push({ id: uid("plc"), schoolId: input.schoolId, sessionId: input.toSessionId, studentId: student.id, classId });
      const classSubjects = [...new Set(s.teachingAssignments.filter((t) => t.classId === classId).map((t) => t.subjectId))].flatMap((id) => {
        const subject = targetSubjects.get(id);
        return subject ? [{ subjectId: subject.id, code: subjectCode(subject), core: !subject.programmeId }] : [];
      });
      for (const subjectId of subjectsToEnrol(classSubjects, previousCodes(student.id))) {
        enrollments.push({ id: uid("enr"), schoolId: input.schoolId, sessionId: input.toSessionId, studentId: student.id, classId, subjectId, enrolledAt: `${target.startDate}T08:00:00.000Z` });
      }
    } else if (row.outcome === "graduate") {
      const g = input.graduation;
      studentPatches.push({ id: student.id, patch: { status: "graduated", graduatedOn: g.graduatedOn, cohortLabel: g.cohortLabel, alumniAccessUntil: g.alumniAccessUntil } });
      userPatches.push({ id: user.id, status: userStatusAfterLeaving(user.id, student.id, !!g.alumniAccessUntil) });
    } else {
      studentPatches.push({ id: student.id, patch: { status: "withdrawn" } });
      userPatches.push({ id: user.id, status: userStatusAfterLeaving(user.id, student.id, false) });
    }
  }

  const run: PromotionRun = {
    id: uid("prm"),
    schoolId: input.schoolId,
    fromSessionId: input.fromSessionId,
    toSessionId: input.toSessionId,
    status: "applied",
    ...(outcomes.some((o) => o.outcome === "graduate") ? input.graduation : {}),
    outcomes,
    createdAt: new Date().toISOString(),
    createdBy: me?.id ?? "system",
  };
  s.insert("promotionRuns", run);
  if (placements.length) s.insertMany("placements", placements);
  if (enrollments.length) s.insertMany("enrollments", enrollments);
  patchPeople(
    new Map(studentPatches.map((p) => [p.id, p.patch])),
    new Map(userPatches.map((u) => [u.id, { status: u.status }])),
  );
  const count = (o: string) => outcomes.filter((x) => x.outcome === o).length;
  const year = s.academicYears.find((y) => y.id === target.academicYearId);
  s.audit({ schoolId: input.schoolId, action: "Students promoted", target: `${year?.name} — ${target.name}: ${count("promote")} promoted, ${count("repeat")} repeating, ${count("graduate")} graduated, ${count("leave")} left`, category: "academic" });
  return { ok: true, run };
}

/** Puts back everything a promotion changed, while its target session hasn't started. */
export function undoPromotion(runId: ID): { ok: true } | { ok: false; error: string } {
  const s = S();
  const run = s.promotionRuns.find((r) => r.id === runId);
  if (!run || run.status !== "applied") return { ok: false, error: "This promotion has already been undone." };
  const target = s.academicSessions.find((x) => x.id === run.toSessionId);
  if (target?.status !== "upcoming") return { ok: false, error: "This session has started, so its class places are real records now and can't be undone together." };
  const ids = new Set(run.outcomes.map((o) => o.studentId));
  s.removeWhere("placements", (p) => p.sessionId === run.toSessionId && ids.has(p.studentId));
  s.removeWhere("enrollments", (e) => e.sessionId === run.toSessionId && ids.has(e.studentId));
  const studentPatches = new Map<ID, Partial<Student>>();
  const userPatches = new Map<ID, Partial<User>>();
  for (const o of run.outcomes) {
    if (needsClass(o.outcome)) continue;
    const student = s.students.find((x) => x.id === o.studentId);
    if (!student) continue;
    studentPatches.set(student.id, { status: o.previousStatus, graduatedOn: undefined, cohortLabel: undefined, alumniAccessUntil: undefined });
    userPatches.set(student.userId, { status: o.previousUserStatus });
  }
  patchPeople(studentPatches, userPatches);
  const me = s.users.find((u) => u.id === s.userId);
  s.update("promotionRuns", run.id, { status: "undone", undoneAt: new Date().toISOString(), undoneBy: me?.id ?? "system" });
  s.audit({ schoolId: run.schoolId, action: "Promotion undone", target: `${run.outcomes.length} students`, category: "academic" });
  return { ok: true };
}

/**
 * Graduates students before the year ends: final-year students usually leave after
 * their exams (spec section 22.4). Their records stay in their sessions.
 */
export function graduateStudents(schoolId: ID, studentIds: ID[], g: GraduationDetails) {
  const s = S();
  const students = s.students.filter((x) => studentIds.includes(x.id) && x.schoolId === schoolId && x.status === "active");
  patchPeople(
    new Map(students.map((st) => [st.id, { status: "graduated" as const, graduatedOn: g.graduatedOn, cohortLabel: g.cohortLabel, alumniAccessUntil: g.alumniAccessUntil }])),
    new Map(students.map((st) => [st.userId, { status: userStatusAfterLeaving(st.userId, st.id, !!g.alumniAccessUntil) }])),
  );
  if (students.length) s.audit({ schoolId, action: "Students graduated", target: `${students.length} students · ${g.cohortLabel}`, category: "academic" });
  return students.length;
}

/** Undoes a graduation or a leaving, e.g. one made by mistake. */
export function reinstateStudent(studentId: ID) {
  const s = S();
  const st = s.students.find((x) => x.id === studentId);
  // A transfer is undone by cancelling it, while the new school hasn't admitted the student (lib/transfers.ts).
  if (!st || st.status === "active" || st.status === "transferred") return;
  s.update("students", st.id, { status: "active", graduatedOn: undefined, cohortLabel: undefined, alumniAccessUntil: undefined });
  s.update("users", st.userId, { status: "active" });
  s.audit({ schoolId: st.schoolId, action: "Student reinstated", target: `${st.firstName} ${st.lastName}`, category: "user" });
}

/**
 * Saves the school's year groups. `renames` maps an old level name to its new one;
 * classes in sessions that aren't closed follow the rename, closed sessions keep
 * the name they had (spec section 6.5).
 */
export function setSchoolLevels(schoolId: ID, levels: string[], renames: Record<string, string> = {}): { ok: true } | { ok: false; error: string } {
  const s = S();
  const school = s.schools.find((x) => x.id === schoolId);
  if (!school) return { ok: false, error: "School not found." };
  const clean = levels.map((l) => l.trim()).filter(Boolean);
  if (clean.length === 0) return { ok: false, error: "Add at least one year group." };
  if (new Set(clean.map((l) => l.toLowerCase())).size !== clean.length) return { ok: false, error: "Each year group needs a different name." };
  const open = new Set(s.academicSessions.filter((x) => x.schoolId === schoolId && x.status !== "closed").map((x) => x.id));
  const openClasses = s.classes.filter((c) => open.has(c.sessionId));
  const renamed = (level: string) => renames[level] ?? level;
  const orphaned = openClasses.filter((c) => !clean.includes(renamed(c.level)));
  if (orphaned.length) return { ok: false, error: `${orphaned.length} classes still use ${[...new Set(orphaned.map((c) => c.level))].join(", ")}. Move them to another year group first.` };
  s.update("schools", schoolId, { levels: clean });
  for (const c of openClasses) if (renamed(c.level) !== c.level) s.update("classes", c.id, { level: renamed(c.level) });
  s.audit({ schoolId, action: "Year groups updated", target: clean.join(" → "), category: "academic" });
  return { ok: true };
}

/** Super Administrator only: whether the school promotes classes together or progresses each student on credit. */
export function setProgressionModel(schoolId: ID, model: ProgressionModel) {
  const s = S();
  const school = s.schools.find((x) => x.id === schoolId);
  if (!school) return;
  requireSchoolInCountry(school);
  s.update("schools", schoolId, { progressionModel: model });
  s.audit({ schoolId, action: "Progression model changed", target: `${school.name} → ${model === "credit" ? "by student" : "by class"}`, category: "school" });
}

// ------------------------------------------------------------------ programme & subject catalogue (spec sections 17.1–17.2)

const COLORS = ["#2563eb", "#16a34a", "#db2777", "#ea580c", "#7c3aed", "#0891b2", "#ca8a04", "#dc2626", "#4f46e5", "#059669"];

/** A school selects programmes it offers from the platform catalogue. */
export function addProgrammesFromCatalogue(schoolId: ID, sessionId: ID, catalogueIds: ID[]) {
  const s = S();
  const have = new Set(s.programmes.filter((p) => p.sessionId === sessionId).map((p) => p.catalogueId));
  const rows = s.catalogueProgrammes
    .filter((c) => catalogueIds.includes(c.id) && !have.has(c.id))
    .map((c) => ({ id: uid("prg"), schoolId, sessionId, catalogueId: c.id, name: c.name, code: c.code, description: c.description, status: "active" as const }));
  s.insertMany("programmes", rows);
  if (rows.length) s.audit({ schoolId, action: "Programmes added from catalogue", target: rows.map((r) => r.name).join(", "), category: "academic" });
  return rows;
}

/**
 * Sets a country's grading scheme, or a school's own; null takes the school
 * back to its country's (spec section 38.2, cpback SaveGradingScheme).
 */
export function saveGradingScheme(owner: { countryId: ID } | { schoolId: ID }, scheme: GradingScheme | null): { ok: true } | { ok: false; error: string } {
  const s = S();
  const problem = scheme ? schemeProblem(scheme) : null;
  if (problem) return { ok: false, error: problem };
  const existing = s.gradingSchemes.find((g) => ("countryId" in owner ? g.countryId === owner.countryId : g.schoolId === owner.schoolId));
  const schoolId = "schoolId" in owner ? owner.schoolId : null;
  const name = "countryId" in owner ? (countryById(owner.countryId)?.name ?? owner.countryId) : (s.schools.find((x) => x.id === owner.schoolId)?.name ?? "");
  if (!scheme) {
    if (!existing || !schoolId) return { ok: true };
    s.remove("gradingSchemes", existing.id);
    s.audit({ schoolId, action: "Grading scheme updated", target: `${name} (the country's)`, category: "assessment" });
    return { ok: true };
  }
  const kept = tidyScheme(scheme);
  if (existing) s.update("gradingSchemes", existing.id, { ...kept, scaleMax: kept.scaleMax, scalePass: kept.scalePass });
  else s.insert("gradingSchemes", { id: uid("grd"), ...owner, ...kept });
  s.audit({ schoolId, action: "Grading scheme updated", target: `${name} (${kept.kind === "scale" ? `marks out of ${kept.scaleMax}, pass from ${kept.scalePass}` : kept.bands.map((b) => b.label).join(", ")})`, category: "assessment" });
  return { ok: true };
}

/** A school selects subjects it offers; electives link to the school's matching programme. */
export function addSubjectsFromCatalogue(schoolId: ID, sessionId: ID, catalogueIds: ID[]) {
  const s = S();
  const have = new Set(s.subjects.filter((x) => x.sessionId === sessionId).map((x) => x.catalogueId));
  const programmes = s.programmes.filter((p) => p.sessionId === sessionId);
  const existingCount = s.subjects.filter((x) => x.sessionId === sessionId).length;
  const rows = s.catalogueSubjects
    .filter((c) => catalogueIds.includes(c.id) && !have.has(c.id))
    .map((c, i) => {
      const owners = programmes.filter((p) => c.programmeCodes.includes(p.code));
      return { id: uid("sub"), schoolId, sessionId, catalogueId: c.id, name: c.name, code: c.code, description: c.description, programmeId: owners.length === 1 ? owners[0]!.id : undefined, color: COLORS[(existingCount + i) % COLORS.length]! };
    });
  s.insertMany("subjects", rows);
  if (rows.length) s.audit({ schoolId, action: "Subjects added from catalogue", target: rows.map((r) => r.name).join(", "), category: "academic" });
  return rows;
}

export function submitCatalogueRequest(input: { kind: "programme" | "subject"; name: string; code: string; description: string; reason: string; schoolId: ID; requestedBy: ID }) {
  const s = S();
  const req = { id: uid("req"), status: "pending" as const, createdAt: new Date().toISOString(), ...input, code: input.code.toUpperCase() };
  s.insert("catalogueRequests", req);
  const school = s.schools.find((x) => x.id === input.schoolId);
  for (const admin of s.users.filter((u) => u.roleId === "role_super_admin")) {
    s.notify({ userId: admin.id, schoolId: null, kind: "system", title: `New ${input.kind} request`, body: `${school?.name} requested the ${input.kind} “${input.name}”.`, href: "/super-admin/catalogue?tab=requests" });
  }
  s.audit({ schoolId: input.schoolId, action: `Catalogue ${input.kind} requested`, target: input.name, category: "academic" });
  return req;
}

/**
 * Approve: the item joins the catalogue (or an existing entry is linked),
 * it is added to the requesting school's active session, and the requester
 * is notified. Decline: the requester is notified with the reason.
 */
export function resolveCatalogueRequest(requestId: ID, decision: { approve: true; name: string; code: string; description: string; existingId?: ID; category?: "core" | "elective" } | { approve: false; note: string }) {
  const s = S();
  const req = s.catalogueRequests.find((r) => r.id === requestId);
  if (!req || req.status !== "pending") return;
  const now = new Date().toISOString();
  const resolver = s.userId ?? undefined;
  if (!decision.approve) {
    s.update("catalogueRequests", requestId, { status: "declined", resolvedAt: now, resolvedBy: resolver, note: decision.note });
    s.notify({ userId: req.requestedBy, schoolId: req.schoolId, kind: "system", title: `Request declined: ${req.name}`, body: decision.note || `Your ${req.kind} request was declined.`, href: req.kind === "programme" ? "/school/programmes" : "/school/subjects" });
    s.audit({ schoolId: req.schoolId, action: `Catalogue ${req.kind} request declined`, target: req.name, category: "academic" });
    return;
  }
  let catalogueId = decision.existingId;
  if (!catalogueId) {
    catalogueId = uid(req.kind === "programme" ? "cat_p" : "cat_s");
    // A request adds to the requesting school's own country catalogue.
    const school = s.schools.find((x) => x.id === req.schoolId);
    const countryId = school ? countryIdOf(school) : undefined;
    if (req.kind === "programme") s.insert("catalogueProgrammes", { id: catalogueId, countryId, name: decision.name, code: decision.code.toUpperCase(), description: decision.description, active: true });
    else s.insert("catalogueSubjects", { id: catalogueId, countryId, name: decision.name, code: decision.code.toUpperCase(), description: decision.description, category: decision.category ?? "elective", programmeCodes: [], active: true });
  }
  s.update("catalogueRequests", requestId, { status: "approved", resolvedAt: now, resolvedBy: resolver, catalogueId, note: decision.existingId ? "Matched to an existing catalogue entry." : "Added to the catalogue." });
  const session = s.academicSessions.find((x) => x.schoolId === req.schoolId && x.status === "active");
  if (session) {
    if (req.kind === "programme") addProgrammesFromCatalogue(req.schoolId, session.id, [catalogueId]);
    else addSubjectsFromCatalogue(req.schoolId, session.id, [catalogueId]);
  }
  s.notify({ userId: req.requestedBy, schoolId: req.schoolId, kind: "system", title: `Request approved: ${decision.name}`, body: `“${decision.name}” is now in the catalogue${session ? " and has been added to your school for the active session" : ""}.`, href: req.kind === "programme" ? "/school/programmes" : "/school/subjects" });
  s.audit({ schoolId: null, action: `Catalogue ${req.kind} approved`, target: `${decision.name} (requested by ${s.schools.find((x) => x.id === req.schoolId)?.shortName})`, category: "academic" });
}

// ------------------------------------------------------------------ teaching & courses

/** A course exists for every subject × class that has a teacher (spec section 24). */
export function ensureCourse(schoolId: ID, sessionId: ID, subjectId: ID, classId: ID, teacherId: ID): Course {
  const s = S();
  const existing = s.courses.find((c) => c.sessionId === sessionId && c.subjectId === subjectId && c.classId === classId);
  if (existing) {
    if (existing.teacherId !== teacherId) s.update("courses", existing.id, { teacherId });
    return { ...existing, teacherId };
  }
  const subject = s.subjects.find((x) => x.id === subjectId);
  const cls = s.classes.find((x) => x.id === classId);
  const course: Course = { id: uid("crs"), schoolId, sessionId, subjectId, classId, teacherId, title: `${subject?.name} — ${cls?.name}`, description: `${subject?.name} for ${cls?.name}.` };
  s.insert("courses", course);
  return course;
}

/** Spec section 20: assign a teacher to a subject for a set of classes. */
/** Students still signing in with only their platform username (no WAEC-prefixed school username yet). */
export function pendingSchoolUsernames(schoolId: ID) {
  const s = S();
  const school = s.schools.find((x) => x.id === schoolId);
  return s.students.filter((st) => st.schoolId === schoolId && needsSchoolUsername(st, school)).length;
}

/**
 * Generates WAEC-prefixed school usernames for every student who doesn't have
 * one — e.g. after the school's WAEC code is added (spec section 10.1). Platform
 * usernames are unchanged, so integrations keep working.
 */
export function generateSchoolUsernames(schoolId: ID): number {
  const s = S();
  const school = s.schools.find((x) => x.id === schoolId);
  if (!school || !isValidWaec(school.waecCode)) return 0;
  const { students, issued } = assignSchoolUsernames(s.students, school);
  if (!issued) return 0;
  const before = new Map(s.students.map((x) => [x.id, x.schoolUsername]));
  const at = new Date().toISOString();
  const notes: AppNotification[] = students
    .filter((st) => st.schoolId === schoolId && st.schoolUsername !== before.get(st.id))
    .map((st) => ({ id: uid("ntf"), userId: st.userId, schoolId, kind: "system", title: "New school username", body: `You can now sign in with ${st.schoolUsername}. Your platform username still works.`, href: "/profile", createdAt: at, readBy: [] }));
  s.mutate((db) => ({ students, notifications: [...notes, ...db.notifications] }));
  s.audit({ schoolId, action: "School usernames generated", target: `${issued} students · prefix ${school.waecCode}`, category: "user" });
  return issued;
}

export function assignTeacher(schoolId: ID, sessionId: ID, subjectId: ID, teacherId: ID, classIds: ID[]) {
  const s = S();
  const existing = s.teachingAssignments.filter((t) => t.sessionId === sessionId && t.subjectId === subjectId);
  // Remove this teacher from classes that were unticked. Teaching groups are never listed to tick, so they stay.
  s.removeWhere("teachingAssignments", (t) => t.sessionId === sessionId && t.subjectId === subjectId && t.teacherId === teacherId && !classIds.includes(t.classId) && !s.classes.find((c) => c.id === t.classId)?.groupOf);
  for (const classId of classIds) {
    const current = existing.find((t) => t.classId === classId);
    if (current) {
      if (current.teacherId !== teacherId) s.update("teachingAssignments", current.id, { teacherId });
    } else {
      s.insert("teachingAssignments", { id: uid("ta"), schoolId, sessionId, subjectId, classId, teacherId });
    }
    ensureCourse(schoolId, sessionId, subjectId, classId, teacherId);
  }
  const subject = s.subjects.find((x) => x.id === subjectId);
  const teacher = s.teachers.find((x) => x.id === teacherId);
  s.audit({ schoolId, action: "Teacher assigned", target: `${teacher?.title} ${teacher?.lastName} → ${subject?.name} (${classIds.length} classes)`, category: "academic" });
}

// ------------------------------------------------------------------ people

export interface StudentInput {
  /** Left out except at institutions with their own numbers: the platform generates it (lib/students.ts). */
  studentNumber?: string;
  jhsIndexNumber?: string;
  /** The ID from the school's own system, if it uses one. */
  schoolSystemId?: string;
  admissionYear?: number;
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: Gender;
  dateOfBirth: string;
  guardianName: string;
  guardianPhone: string;
  email?: string;
  classId?: string;
}

export function createStudents(schoolId: ID, sessionId: ID | null, rows: StudentInput[], opts: { autoEnroll?: boolean; source?: "manual" | "import" } = {}) {
  const s = S();
  const school = s.schools.find((x) => x.id === schoolId);
  const users: User[] = [];
  const students: Student[] = [];
  // Student IDs are generated here, never typed in, unless the institution has its own numbers.
  const thisYear = new Date().getFullYear();
  const generated = school ? nextStudentNumbers(school, s.students.filter((x) => x.schoolId === schoolId), rows.map((r) => r.admissionYear ?? thisYear)) : [];
  const levelOfClass = new Map(s.classes.filter((c) => c.schoolId === schoolId).map((c) => [c.id, c.level]));
  const indexOf = (r: StudentInput) => {
    const rules = school && studentRules(school, levelOfClass.get(r.classId ?? ""));
    return rules?.indexNumber && r.jhsIndexNumber && r.admissionYear ? indexNumberOf(r.jhsIndexNumber, r.admissionYear) : "";
  };
  // Someone who already joined Vacation Classes keeps that account (spec section 10.1.1).
  const vacation = findVacationAccounts(rows.map((r) => ({ ...r, index: indexOf(r), email: r.email ?? "" })), schoolId, s);
  rows.forEach((r, i) => {
    // At a school with several categories, the class decides what applies.
    const rules = school && studentRules(school, levelOfClass.get(r.classId ?? ""));
    const account = vacation[i]!;
    const userId = account.userId ?? uid("usr");
    const studentId = uid("stu");
    const studentNumber = r.studentNumber?.trim() || generated[i] || uid("STU");
    const indexNumber = rules?.indexNumber && r.jhsIndexNumber && r.admissionYear ? indexNumberOf(r.jhsIndexNumber, r.admissionYear) : undefined;
    if (!account.userId) users.push({ id: userId, ...nameFields(r), email: (!account.email && r.email?.trim().toLowerCase()) || undefined, roleId: "role_student", schoolId, status: "invited", avatarColor: color() });
    students.push({ id: studentId, userId, schoolId, studentNumber, firstName: r.firstName, middleName: r.middleName?.trim() || undefined, lastName: r.lastName, gender: r.gender, dateOfBirth: r.dateOfBirth, guardianName: r.guardianName, guardianPhone: r.guardianPhone, jhsIndexNumber: r.jhsIndexNumber, schoolSystemId: r.schoolSystemId?.trim() || undefined, admissionYear: r.admissionYear, indexNumber, status: "active", createdAt: new Date().toISOString() });
  });
  s.insertMany("users", users);
  s.insertMany("students", students);
  for (const { userId } of vacation) {
    if (!userId || !school) continue;
    s.update("users", userId, { schoolId, vacationLinkAsked: true });
    s.notify({ userId, schoolId, kind: "system", title: `${school.name} added you`, body: `Your school added you to its classes, on the account you use for Vacation Classes. Your email or username and your password are the same. If this isn't your school, tell ${school.name} at once.`, href: "/student/dashboard" });
  }
  if (sessionId) {
    rows.forEach((r, i) => {
      if (r.classId) placeStudents(schoolId, sessionId, [students[i]!.id], r.classId, { autoEnroll: opts.autoEnroll, silent: true });
    });
  }
  s.audit({ schoolId, action: opts.source === "import" ? "Student imported" : "Student created", target: rows.length === 1 ? `${rows[0]!.firstName} ${rows[0]!.lastName}` : `${rows.length} records`, category: "user" });
  return students;
}

// ------------------------------------------------------------------ sign-in slips (spec section 10.1)

export interface SignInSlip {
  studentId: ID;
  name: string;
  /** The student's class; "" on a parent's slip, or for a student with no class yet. */
  className: string;
  /** For a parent or guardian: the student they follow. */
  parentOf?: string;
  username: string;
  code: string;
  /** Replaces a password they already have, so it ends sooner. */
  reset: boolean;
  expiresAt: string;
}

/**
 * Issues a new one-time sign-in code to each current student given, cancelling
 * any earlier one. The codes are returned here and nowhere else, to be printed
 * on slips and, when `sms` is on, texted to each guardian's phone.
 */
export function issueActivationCodes(schoolId: ID, studentIds: ID[], opts: { sms: boolean; activateUrl: string }): { slips: SignInSlip[]; expiresAt: string; texted: number } {
  const s = S();
  const now = new Date();
  const createdAt = now.toISOString();
  const first = new Date(now.getTime() + ACTIVATION_DAYS * 86_400_000).toISOString();
  const soon = new Date(now.getTime() + RESET_HOURS * 3_600_000).toISOString();
  const school = s.schools.find((x) => x.id === schoolId);
  const current = s.academicSessions.find((x) => x.schoolId === schoolId && x.status === "active")?.id;
  const classes = new Map(s.classes.map((c) => [c.id, c.name]));
  const classOf = new Map(s.placements.filter((p) => p.sessionId === current).map((p) => [p.studentId, classes.get(p.classId) ?? ""]));
  const users = new Map(s.users.map((u) => [u.id, u]));
  const wanted = new Set(studentIds);

  const slips: SignInSlip[] = [];
  const codes: ActivationCode[] = [];
  const texts: SmsMessage[] = [];
  for (const st of s.students) {
    const user = users.get(st.userId);
    if (!wanted.has(st.id) || st.schoolId !== schoolId || st.status !== "active" || !user || user.status === "disabled") continue;
    const code = makeActivationCode();
    const reset = user.status !== "invited";
    const expiresAt = reset ? soon : first;
    const username = st.schoolUsername ?? user.username ?? "";
    codes.push({ id: uid("act"), userId: user.id, codeHash: hashActivationCode(user.id, code), createdAt, expiresAt, issuedBy: s.userId, attempts: 0 });
    slips.push({ studentId: st.id, name: `${st.firstName} ${st.lastName}`, className: classOf.get(st.id) ?? "", username, code, reset, expiresAt });
    // The outbox keeps the message without its code.
    if (opts.sms && st.guardianPhone.replace(/\D/g, "").length >= 9)
      texts.push({ id: uid("sms"), schoolId, studentId: st.id, kind: "signin_code", to: st.guardianPhone, body: reset ? `${school?.name}: code for ${st.firstName} to choose a new password on ${s.settings.platformName}: ****-****. Username ${username}. Use it at ${opts.activateUrl} by ${new Date(expiresAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}. Only share it with ${st.firstName}.` : `${school?.name}: ${st.firstName} can now sign in to ${s.settings.platformName}. Username ${username}, one-time code ****-****. Set a password at ${opts.activateUrl} by ${new Date(expiresAt).toLocaleDateString("en-GB")}.`, sentAt: createdAt, status: "sent" });
  }
  const expiresAt = slips.some((x) => x.reset) ? soon : first;
  if (!slips.length) return { slips, expiresAt, texted: 0 };
  const replaced = new Set(codes.map((c) => c.userId));
  s.mutate((db) => ({ activationCodes: [...db.activationCodes.filter((c) => !replaced.has(c.userId)), ...codes], smsMessages: [...db.smsMessages, ...texts] }));
  s.audit({ schoolId, action: "Sign-in codes issued", target: slips.length === 1 ? slips[0]!.name : texts.length ? `${slips.length} students · ${texts.length} texted to guardians` : `${slips.length} students`, category: "user" });
  slips.sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }) || a.name.localeCompare(b.name));
  return { slips, expiresAt, texted: texts.length };
}

/** A one-time code for a parent (spec section 22.3): their first password without an email, or a new one. */
export function issueGuardianCode(linkId: ID, opts: { sms: boolean; activateUrl: string }): { slips: SignInSlip[]; expiresAt: string; texted: number } {
  const s = S();
  const link = s.guardianLinks.find((l) => l.id === linkId);
  const user = s.users.find((u) => u.id === link?.guardianUserId);
  const student = s.students.find((x) => x.id === link?.studentId);
  if (!link || !user || !student || user.status === "disabled") return { slips: [], expiresAt: new Date().toISOString(), texted: 0 };
  const now = new Date();
  const reset = user.status !== "invited";
  const expiresAt = new Date(now.getTime() + (reset ? RESET_HOURS * 3_600_000 : ACTIVATION_DAYS * 86_400_000)).toISOString();
  const code = makeActivationCode();
  const username = user.username ?? "";
  const record: ActivationCode = { id: uid("act"), userId: user.id, codeHash: hashActivationCode(user.id, code), createdAt: now.toISOString(), expiresAt, issuedBy: s.userId, attempts: 0 };
  const text = opts.sms && (user.phone ?? "").replace(/\D/g, "").length >= 9;
  const school = s.schools.find((x) => x.id === link.schoolId);
  const first = user.name.split(" ")[0]!;
  const sms: SmsMessage[] = text ? [{ id: uid("sms"), schoolId: link.schoolId, studentId: student.id, kind: "signin_code", to: user.phone!, body: `${school?.name}: ${first} can now sign in to ${s.settings.platformName}. Username ${username}, one-time code ****-****. Set a password at ${opts.activateUrl} by ${new Date(expiresAt).toLocaleDateString("en-GB")}.`, sentAt: now.toISOString(), status: "sent" }] : [];
  s.mutate((db) => ({ activationCodes: [...db.activationCodes.filter((c) => c.userId !== user.id), record], smsMessages: [...db.smsMessages, ...sms] }));
  s.audit({ schoolId: link.schoolId, action: "Sign-in codes issued", target: user.name, category: "user" });
  return { slips: [{ studentId: student.id, name: user.name, className: "", parentOf: `${student.firstName} ${student.lastName}`, username, code, reset, expiresAt }], expiresAt, texted: sms.length };
}

const ACTIVATION_ERROR: Record<Exclude<ActivationCheck, "ok">, string> = {
  wrong: "That username and code don't match. Check your sign-in slip and try again.",
  used: "This code has already been used. Sign in with your password, or ask your school for a new slip.",
  expired: "This code has expired. Ask your school for a new sign-in slip.",
  locked: "Too many wrong tries, so this code no longer works. Ask your school for a new sign-in slip.",
};

/**
 * A student who can't use an emailed link asks their school for a new password.
 * They choose their school first, then give their username or a number they
 * know: exam number, Student ID or the school's own ID. A number is only looked
 * up in the school chosen.
 * It only tells the school's administrators, once until they have read it.
 * Anyone can type a classmate's number, so nothing is sent from here.
 */
export function askForPasswordHelp(username: string, schoolId: ID) {
  const s = S();
  const match = resolveSignIn(username, s);
  const signsIn = match.ok && match.userIds.length === 1 ? s.users.find((u) => u.id === match.userIds[0]) : undefined;
  const student = (signsIn && s.students.find((x) => x.userId === signsIn.id && x.schoolId === signsIn.schoolId && x.status === "active")) ?? studentByNumber(username, schoolId, s.students, s.schools);
  const user = student && s.users.find((u) => u.id === student.userId);
  if (!user || !student || user.roleId !== "role_student" || user.status === "disabled") return;
  const href = `/school/students/${student.id}`;
  const name = `${student.firstName} ${student.lastName}`;
  const title = `Password help for ${name}`;
  for (const admin of s.users.filter((u) => u.roleId === "role_school_admin" && u.schoolId === student.schoolId && u.status !== "disabled")) {
    if (s.notifications.some((n) => n.userId === admin.id && n.href === href && n.title === title && !n.readBy.includes(admin.id))) continue;
    s.notify({ userId: admin.id, schoolId: student.schoolId, kind: "system", title, body: `${name} (${student.schoolUsername ?? user.username ?? ""}) can't sign in and can't use an emailed link. Phone the guardian number on the student's record to check, then reset the password with a code. You can text the code to the guardian.`, href });
  }
}

/**
 * A student joins the Vacation Classes account they made themselves with the
 * one from their school (spec section 10.1.1). Being signed in to one and
 * giving the other's password proves both are theirs. Answers with the problem
 * to show, or null once joined.
 */
export function joinVacationAccount(userId: ID, identifier: string, password: string): { field?: "identifier" | "password"; message: string } | null {
  const s = S();
  const user = s.users.find((u) => u.id === userId);
  if (!user || !couldLinkVacation(user, s.students, s.schools)) return { message: "This account can't be joined with another one. It may be joined already." };
  const match = resolveSignIn(identifier, s);
  const other = match.ok && match.userIds.length === 1 ? s.users.find((u) => u.id === match.userIds[0]) : undefined;
  if (!other || (s.passwords[other.id] ?? DEMO_PASSWORD) !== password) return { field: "password", message: "That email or username and password don't match a Vacation Classes account." };
  if (other.id === userId) return { field: "identifier", message: "That is the account you are using now. Enter the one you made for Vacation Classes." };
  if (!unclaimedVacationRecords(s.students, s.users, s.schools).some((x) => x.user.id === other.id)) return { field: "identifier", message: "That isn't a Vacation Classes account. If you moved from another school, ask your new school to admit your transfer." };
  // Records of closed sessions move too, so this doesn't go through the store's closed-session check.
  useStore.setState(joinedAccounts(s, userId, other.id));
  S().audit({ schoolId: user.schoolId, action: "Vacation Classes account joined", target: `${user.name} (${other.username ?? ""} into ${user.username ?? ""})`, category: "user" });
  return null;
}

/** Checks the username and code on a sign-in slip. A wrong code counts towards locking it. */
export function checkSignInSlip(username: string, code: string): { ok: true; userId: ID; firstName: string; pin: boolean } | { ok: false; error: string } {
  const s = S();
  const match = resolveSignIn(username, s);
  const user = match.ok && match.userIds.length === 1 ? s.users.find((u) => u.id === match.userIds[0]) : undefined;
  const record = user && activationCodeOf(s.activationCodes, user.id);
  const result = checkActivationCode(record, code);
  if (result === "wrong" && record) s.update("activationCodes", record.id, { attempts: record.attempts + 1 });
  if (result !== "ok" || !user) return { ok: false, error: ACTIVATION_ERROR[result === "ok" ? "wrong" : result] };
  if (user.status === "disabled") return { ok: false, error: "This account has been disabled. Contact your administrator." };
  return { ok: true, userId: user.id, firstName: user.name.split(" ")[0]!, pin: studentCategory(user.id) === "Primary" };
}

/** The school category a student's current class belongs to; undefined at a school with several when they have no class yet. */
function studentCategory(userId: ID) {
  const s = S();
  const student = s.students.find((x) => x.userId === userId && x.schoolId === s.users.find((u) => u.id === userId)?.schoolId);
  const school = student && s.schools.find((x) => x.id === student.schoolId);
  if (!school) return undefined;
  const current = s.academicSessions.find((x) => x.schoolId === school.id && x.status === "active")?.id;
  const classId = s.placements.find((p) => p.studentId === student.id && p.sessionId === current)?.classId;
  return categoryOfLevel(school, s.classes.find((c) => c.id === classId)?.level);
}

/** Sets the password chosen with a sign-in slip, uses up its code and signs the student or parent in. */
export function activateAccount(username: string, code: string, password: string): { ok: true; parent: boolean } | { ok: false; error: string } {
  const checked = checkSignInSlip(username, code);
  if (!checked.ok) return checked;
  const problem = newPasswordProblem(password, checked.pin);
  if (problem) return { ok: false, error: problem };
  const s = S();
  const used = activationCodeOf(s.activationCodes, checked.userId)!;
  const user = s.users.find((u) => u.id === checked.userId)!;
  s.update("activationCodes", used.id, { usedAt: new Date().toISOString() });
  s.setPassword(checked.userId, password);
  // A replaced password: the student is told who gave the code out, so a misused one is noticed.
  if (user.status !== "invited") {
    const by = s.users.find((u) => u.id === used.issuedBy)?.name ?? "your school";
    s.notify({ userId: user.id, schoolId: user.schoolId, kind: "system", title: "New password chosen", body: `Your password was changed with a one-time code from ${by}. If this wasn't you, tell your school at once.` });
  }
  const res = s.login(username, password);
  return res.ok ? { ok: true, parent: user.roleId === "role_guardian" } : res;
}

/**
 * The subjects a student takes in `classId`: its core subjects, plus the electives
 * whose catalogue codes they took before (`previousCodes`). With no earlier
 * subjects they get all of the class's subjects, as in promotion (spec section 22.4).
 */
function classSubjectsFor(classId: ID, sessionId: ID, previousCodes: Set<string>): ID[] {
  const s = S();
  const subjects = new Map(s.subjects.filter((x) => x.sessionId === sessionId).map((x) => [x.id, x]));
  const offered = [...new Set(s.teachingAssignments.filter((t) => t.classId === classId).map((t) => t.subjectId))].flatMap((id) => {
    const subject = subjects.get(id);
    return subject ? [{ subjectId: subject.id, code: subjectCode(subject), core: !subject.programmeId }] : [];
  });
  return subjectsToEnrol(offered, previousCodes);
}

/** Catalogue codes of the subjects a student is registered for in a session. */
export function registeredCodes(studentId: ID, sessionId: ID): Set<string> {
  const s = S();
  const subjects = new Map(s.subjects.map((x) => [x.id, x]));
  return new Set(
    s.enrollments
      .filter((e) => e.studentId === studentId && e.sessionId === sessionId)
      .flatMap((e) => {
        const subject = subjects.get(e.subjectId);
        return subject ? [subjectCode(subject)] : [];
      }),
  );
}

/** Registers a student for a class's subjects, from `from` (YYYY-MM-DD) when they join part-way through. */
export function registerForClass(schoolId: ID, sessionId: ID, studentId: ID, classId: ID, previousCodes: Set<string>, from?: string): Enrollment[] {
  const at = new Date().toISOString();
  return classSubjectsFor(classId, sessionId, previousCodes).map((subjectId) => ({ id: uid("enr"), schoolId, sessionId, studentId, classId, subjectId, enrolledAt: at, ...(from ? { from } : {}) }));
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Moves a student to another class part-way through a session (spec section 22.5).
 * Their registrations in the old class are kept as past registrations, so work due
 * before `movedOn` still counts there; in the new class they take its core subjects
 * and the electives they had, and only work due from `movedOn` counts. Before the
 * session starts nothing has happened yet, so the student is simply placed again.
 */
export function changeClass(studentId: ID, sessionId: ID, toClassId: ID, opts: { movedOn?: string; reason?: string } = {}): { ok: true; move?: ClassMove } | { ok: false; error: string } {
  const s = S();
  const session = s.academicSessions.find((x) => x.id === sessionId);
  const student = s.students.find((x) => x.id === studentId);
  const placement = s.placements.find((p) => p.studentId === studentId && p.sessionId === sessionId);
  const to = s.classes.find((c) => c.id === toClassId && c.sessionId === sessionId);
  if (!session || !student || !to) return { ok: false, error: "Choose a class in this session." };
  if (session.status === "closed") return { ok: false, error: "This session is closed, so its classes can't change." };
  if (student.status !== "active") return { ok: false, error: "Only current students can change class." };
  if (!placement) return { ok: false, error: "This student isn't in a class this session yet. Assign them to one instead." };
  if (placement.classId === toClassId) return { ok: false, error: "The student is already in this class." };
  const movedOn = opts.movedOn ?? today();
  const started = movedOn > session.startDate;
  if (started && movedOn > today()) return { ok: false, error: "The move can't be in the future." };
  if (movedOn > session.endDate) return { ok: false, error: "That date is after this session ends." };

  const codes = registeredCodes(studentId, sessionId);
  const old = s.enrollments.filter((e) => e.studentId === studentId && e.sessionId === sessionId);
  const from = s.classes.find((c) => c.id === placement.classId);
  const me = s.users.find((u) => u.id === s.userId);
  const move: ClassMove | undefined = started ? { id: uid("mov"), schoolId: student.schoolId, sessionId, studentId, fromClassId: placement.classId, toClassId, movedOn, reason: opts.reason?.trim() || undefined, createdAt: new Date().toISOString(), createdBy: me?.id ?? "system" } : undefined;
  const fresh = registerForClass(student.schoolId, sessionId, studentId, toClassId, codes, started ? movedOn : undefined);
  const oldIds = new Set(old.map((e) => e.id));
  s.mutate((db) => ({
    placements: db.placements.map((p) => (p.id === placement.id ? { ...p, classId: toClassId } : p)),
    enrollments: [...db.enrollments.filter((e) => !oldIds.has(e.id)), ...fresh],
    ...(move ? { classMoves: [...db.classMoves, move], pastEnrollments: [...db.pastEnrollments, ...old.map((e) => ({ ...e, until: movedOn, moveId: move.id }))] } : {}),
  }));
  settleGroups(sessionId, [studentId]);
  s.notify({ userId: student.userId, schoolId: student.schoolId, kind: "system", title: "You've moved class", body: `You're now in ${to.name}${started ? ` from ${new Date(`${movedOn}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}. Your subjects and timetable follow your new class.`, href: "/student/subjects" });
  s.audit({ schoolId: student.schoolId, action: "Student changed class", target: `${student.firstName} ${student.lastName}: ${from?.name ?? "?"} → ${to.name}${started ? ` from ${movedOn}` : ""}`, category: "academic" });
  return { ok: true, move };
}

/** Assigns students to a class for the session; optionally registers them for the class's subjects. Students already in another class move there (changeClass). */
export function placeStudents(schoolId: ID, sessionId: ID, studentIds: ID[], classId: ID, opts: { autoEnroll?: boolean; silent?: boolean } = {}) {
  const s = S();
  const placed = new Map(s.placements.filter((p) => p.sessionId === sessionId && studentIds.includes(p.studentId)).map((p) => [p.studentId, p.classId]));
  // Moving a placed student keeps their earlier work with their old class and their registrations matching the new one.
  const moving = studentIds.filter((id) => placed.has(id) && placed.get(id) !== classId && s.students.find((x) => x.id === id)?.status === "active");
  for (const id of moving) changeClass(id, sessionId, classId);
  studentIds = studentIds.filter((id) => !placed.has(id));
  if (!studentIds.length) return;
  s.insertMany("placements", studentIds.map((studentId) => ({ id: uid("plc"), schoolId, sessionId, studentId, classId })));
  if (opts.autoEnroll) {
    const subjectIds = [...new Set(s.teachingAssignments.filter((t) => t.classId === classId).map((t) => t.subjectId))];
    enroll(schoolId, sessionId, classId, studentIds, subjectIds, true);
  }
  if (!opts.silent) {
    const cls = s.classes.find((c) => c.id === classId);
    s.audit({ schoolId, action: "Students assigned to class", target: `${studentIds.length} → ${cls?.name}`, category: "academic" });
  }
}

/** Vacation Classes: registrations follow the student's programme where a subject is split (spec section 49.1.5). */
export function settleGroups(sessionId: ID, studentIds: ID[]) {
  const s = S();
  const session = s.academicSessions.find((x) => x.id === sessionId);
  const next = session && settled(s, session, studentIds, today());
  if (next) s.mutate(() => next);
}

/** Spec section 21: register students for subjects within a class (idempotent). */
export function enroll(schoolId: ID, sessionId: ID, classId: ID, studentIds: ID[], subjectIds: ID[], silent = false) {
  const s = S();
  const have = new Set(s.enrollments.filter((e) => e.sessionId === sessionId).map((e) => `${e.studentId}:${e.subjectId}`));
  const now = new Date().toISOString();
  const rows = studentIds.flatMap((studentId) => subjectIds.filter((subjectId) => !have.has(`${studentId}:${subjectId}`)).map((subjectId) => ({ id: uid("enr"), schoolId, sessionId, studentId, classId, subjectId, enrolledAt: now })));
  if (rows.length) s.insertMany("enrollments", rows);
  settleGroups(sessionId, studentIds);
  if (!silent && rows.length) s.audit({ schoolId, action: "Students registered for subjects", target: `${studentIds.length} students × ${subjectIds.length} subjects`, category: "academic" });
  return rows.length;
}

export function unenroll(sessionId: ID, studentIds: ID[], subjectIds: ID[]) {
  const s = S();
  const before = s.enrollments.length;
  s.removeWhere("enrollments", (e) => e.sessionId === sessionId && studentIds.includes(e.studentId) && subjectIds.includes(e.subjectId));
  const removed = before - S().enrollments.length;
  if (removed) s.audit({ schoolId: s.academicSessions.find((x) => x.id === sessionId)?.schoolId ?? null, action: "Registration removed", target: `${removed} subject registrations`, category: "academic" });
  return removed;
}

/** A teacher's account keeps the name parts; the name shown carries the title. */
const teacherUser = (t: Pick<Teacher, "title" | "firstName" | "middleName" | "lastName">) => ({ ...nameFields(t), name: [t.title, t.firstName, t.middleName, t.lastName].filter(Boolean).join(" ") });

export function createTeacher(schoolId: ID, t: Omit<Teacher, "id" | "userId" | "schoolId"> & { email: string }) {
  const s = S();
  const userId = uid("usr");
  const { email, ...rest } = t;
  s.insert("users", { id: userId, ...teacherUser(t), email, phone: t.phone, roleId: "role_teacher", schoolId, status: "invited", avatarColor: color() });
  const teacher: Teacher = { ...rest, id: uid("tch"), userId, schoolId };
  s.insert("teachers", teacher);
  s.audit({ schoolId, action: "Teacher added", target: `${t.title} ${t.firstName} ${t.lastName}`, category: "user" });
  return teacher;
}

/** Bulk teacher import (spec section 23.1). Staff IDs left blank are numbered after the school's existing ones. */
export function createTeachers(schoolId: ID, rows: (Omit<Teacher, "id" | "userId" | "schoolId" | "staffNumber"> & { email: string; staffNumber?: string })[]) {
  const s = S();
  const school = s.schools.find((x) => x.id === schoolId);
  let next = nextStaffSeq(s.teachers.filter((t) => t.schoolId === schoolId).map((t) => t.staffNumber), school?.shortName);
  const users: User[] = [];
  const teachers: Teacher[] = rows.map(({ email, ...t }) => {
    const userId = uid("usr");
    users.push({ id: userId, ...teacherUser(t), email, phone: t.phone, roleId: "role_teacher", schoolId, status: "invited", avatarColor: color() });
    const staffNumber = t.staffNumber?.trim() || generatedStaffId(school?.shortName, next++);
    return { ...t, staffNumber, id: uid("tch"), userId, schoolId };
  });
  s.insertMany("users", users);
  s.insertMany("teachers", teachers);
  s.audit({ schoolId, action: "Teachers imported", target: `${teachers.length} teachers`, category: "user" });
  return teachers;
}

/** Super Administrator: adds programmes to the platform catalogue that every school chooses from (spec section 17.1). */
export function importCatalogueProgrammes(countryId: ID, rows: Omit<CatalogueProgramme, "id" | "active" | "countryId">[]) {
  const s = S();
  const items = rows.map((r) => ({ ...r, countryId, id: uid("cprg"), active: true }));
  s.insertMany("catalogueProgrammes", items);
  s.audit({ schoolId: null, action: "Catalogue programmes imported", target: `${items.length} programmes · ${countryById(countryId)?.name ?? countryId}`, category: "academic" });
  return items;
}

export function importCatalogueSubjects(countryId: ID, rows: Omit<CatalogueSubject, "id" | "active" | "countryId">[]) {
  const s = S();
  const items = rows.map((r) => ({ ...r, countryId, id: uid("csub"), active: true }));
  s.insertMany("catalogueSubjects", items);
  s.audit({ schoolId: null, action: "Catalogue subjects imported", target: `${items.length} subjects · ${countryById(countryId)?.name ?? countryId}`, category: "academic" });
  return items;
}

/** Classes from a file, checked beforehand (spec section 23.3). */
export function importClasses(schoolId: ID, sessionId: ID, rows: Pick<SchoolClass, "name" | "level" | "programmeId" | "capacity" | "classTeacherId">[]) {
  const s = S();
  const items = rows.map((r) => ({ ...r, id: uid("cls"), schoolId, sessionId, status: "active" as const }));
  s.insertMany("classes", items);
  s.audit({ schoolId, action: "Classes imported", target: items.length === 1 ? "1 class" : `${items.length} classes`, category: "academic" });
  return items;
}

// ------------------------------------------------------------------ LMS

export function notifyCourseStudents(course: Course, n: { kind: Parameters<ReturnType<typeof S>["notify"]>[0]["kind"]; title: string; body: string; href: string }) {
  const s = S();
  const studentIds = new Set(s.enrollments.filter((e) => e.classId === course.classId && e.subjectId === course.subjectId).map((e) => e.studentId));
  // Students who have left (transferred, withdrawn) keep their registrations as a record but get no news.
  for (const st of s.students.filter((x) => studentIds.has(x.id) && x.status === "active")) s.notify({ userId: st.userId, schoolId: course.schoolId, ...n });
}

export function publishAssessment(a: Assessment) {
  const s = S();
  const course = s.courses.find((c) => c.id === a.courseId);
  if (course && a.status === "published") {
    notifyCourseStudents(course, {
      kind: a.type === "quiz" ? "quiz" : "assignment",
      title: a.type === "quiz" ? "New quiz" : a.type === "assignment" ? "New assignment" : "New assessment",
      body: `${a.title} (${course.title}) is due ${new Date(a.dueDate).toDateString()}.`,
      href: a.type === "quiz" ? "/student/quizzes" : "/student/assignments",
    });
  }
}

export function submitAssessment(assessment: Assessment, studentId: ID, answers: Record<string, string>, extra: { fileName?: string; text?: string } = {}): Submission {
  const s = S();
  const { score, needsManual } = autoMark(assessment, answers);
  const late = new Date() > new Date(assessment.dueDate);
  const hasObjective = assessment.questions.some((q) => isAutoMarked(q.type));
  const autoGraded = hasObjective && !needsManual;
  const sub: Submission = {
    id: uid("smb"),
    assessmentId: assessment.id,
    studentId,
    submittedAt: new Date().toISOString(),
    answers,
    ...extra,
    score: autoGraded ? score : null,
    status: autoGraded ? "graded" : late ? "late" : "submitted",
    gradedAt: autoGraded ? new Date().toISOString() : undefined,
    feedback: autoGraded ? "Auto-marked." : undefined,
  };
  s.removeWhere("submissions", (x) => x.assessmentId === assessment.id && x.studentId === studentId);
  s.insert("submissions", sub);
  // Handing it in completes its item in the course (spec section 26).
  for (const c of s.contents) if (isAssessmentItem(c) && c.refId === assessment.id) s.completeContent(studentId, c.id);
  return sub;
}

export function gradeSubmission(submission: Submission, score: number, feedback: string) {
  const s = S();
  s.update("submissions", submission.id, { score, feedback, status: "graded", gradedAt: new Date().toISOString() });
  const a = s.assessments.find((x) => x.id === submission.assessmentId);
  const st = s.students.find((x) => x.id === submission.studentId);
  if (a && st) {
    // The latest copy, so marks made on the document in the same sitting are counted.
    const marks = S().submissions.find((x) => x.id === submission.id)?.marks ?? [];
    const onDoc = marks.length ? " Your teacher marked your work on the document." : "";
    s.notify({ userId: st.userId, schoolId: st.schoolId, kind: "graded", title: `${a.type === "quiz" ? "Quiz" : "Assignment"} graded`, body: `${a.title}: ${score}/${a.totalMarks}.${onDoc}`, href: `/student/assessments/${a.id}` });
  }
}

/** Gradebook direct entry — creates a graded record when the student had no submission. */
export function setScore(assessment: Assessment, studentId: ID, score: number | null) {
  const s = S();
  const existing = s.submissions.find((x) => x.assessmentId === assessment.id && x.studentId === studentId);
  if (score === null) {
    if (existing) s.update("submissions", existing.id, { score: null, status: "submitted" });
    return;
  }
  if (existing) s.update("submissions", existing.id, { score, status: "graded", gradedAt: new Date().toISOString() });
  else s.insert("submissions", { id: uid("smb"), assessmentId: assessment.id, studentId, submittedAt: new Date().toISOString(), answers: {}, score, status: "graded", gradedAt: new Date().toISOString() });
}

// ------------------------------------------------------------------ live classroom (spec section 33)

export function scheduleLive(course: Course, input: { title: string; description?: string; scheduledAt: string; durationMinutes: number; waitingRoom: boolean }, startNow = false): LiveSession {
  const s = S();
  const live: LiveSession = { id: uid("live"), schoolId: course.schoolId, sessionId: course.sessionId, courseId: course.id, subjectId: course.subjectId, classId: course.classId, teacherId: course.teacherId, status: "scheduled", ...input };
  s.insert("liveSessions", live);
  // Started at once: students hear only that it has started.
  if (startNow) {
    startLive(live.id);
    return live;
  }
  notifyCourseStudents(course, { kind: "live_upcoming", title: "Upcoming live class", body: `${course.title}: ${input.title} — ${new Date(input.scheduledAt).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.`, href: "/student/live" });
  s.audit({ schoolId: course.schoolId, action: "Live class scheduled", target: `${input.title} (${course.title})`, category: "live" });
  return live;
}

/**
 * Changes a class that hasn't started yet: its topic, description, time, length
 * or waiting room. Once it has started (or ended, or been cancelled) it can't be
 * changed. Students are told when the time moves.
 */
export function updateLive(liveId: ID, input: { title: string; description?: string; scheduledAt: string; durationMinutes: number; waitingRoom: boolean }): LiveSession | undefined {
  const s = S();
  const live = s.liveSessions.find((l) => l.id === liveId);
  if (!live || live.status !== "scheduled") return;
  s.update("liveSessions", liveId, input);
  const course = s.courses.find((c) => c.id === live.courseId);
  const moved = live.scheduledAt !== input.scheduledAt || live.durationMinutes !== input.durationMinutes;
  if (course && moved) {
    const when = new Date(input.scheduledAt).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    notifyCourseStudents(course, { kind: "live_upcoming", title: "Live class rescheduled", body: `${course.title}: ${input.title} is now ${when} (${input.durationMinutes} min).`, href: "/student/live" });
  }
  s.audit({ schoolId: live.schoolId, action: moved ? "Live class rescheduled" : "Live class updated", target: `${input.title}${course ? ` (${course.title})` : ""}`, category: "live" });
  return S().liveSessions.find((l) => l.id === liveId);
}

export const DEFAULT_LIVE_CONTROLS: LiveControls = { allowVideo: true, allowUnmute: true };

/** Host changes what members may do in the room (spec section 32 classroom management). */
export function setLiveControls(liveId: ID, patch: Partial<LiveControls>) {
  const live = S().liveSessions.find((l) => l.id === liveId);
  if (live) forRunningClass(liveId, () => S().update("liveSessions", liveId, { controls: { ...DEFAULT_LIVE_CONTROLS, ...live.controls, ...patch } }));
}

/** Removes a member from a live class. They stay out, even from the lobby, until the host lets them back. */
export function removeFromLive(liveId: ID, userId: ID) {
  const live = S().liveSessions.find((l) => l.id === liveId);
  if (live && !live.removedUserIds?.includes(userId)) forRunningClass(liveId, () => S().update("liveSessions", liveId, { removedUserIds: [...(live.removedUserIds ?? []), userId] }));
}

export function allowBackToLive(liveId: ID, userId: ID) {
  const live = S().liveSessions.find((l) => l.id === liveId);
  if (live) forRunningClass(liveId, () => S().update("liveSessions", liveId, { removedUserIds: (live.removedUserIds ?? []).filter((x) => x !== userId) }));
}

/**
 * Starts the class and tells every enrolled student: an in-app notification
 * (which the student's app also raises as a device notification) and, for
 * students with an email address who haven't turned it off, an email.
 */
export function startLive(liveId: ID): { notified: number; emailed: number } | undefined {
  const s = S();
  const live = s.liveSessions.find((l) => l.id === liveId);
  if (!live || live.status === "live") return;
  s.update("liveSessions", liveId, { status: "live", startedAt: new Date().toISOString() });
  const course = s.courses.find((c) => c.id === live.courseId);
  s.audit({ schoolId: live.schoolId, action: "Live class started", target: live.title, category: "live" });
  if (!course) return { notified: 0, emailed: 0 };
  const href = `/classroom/${liveId}/lobby`;
  notifyCourseStudents(course, { kind: "live_starting", title: "Live class starting", body: `${course.title}: ${live.title} has started. Join now.`, href });

  const studentIds = new Set(s.enrollments.filter((e) => e.classId === course.classId && e.subjectId === course.subjectId).map((e) => e.studentId));
  const users = s.students.filter((st) => studentIds.has(st.id)).map((st) => s.users.find((u) => u.id === st.userId)).filter((u): u is User => !!u && u.status !== "disabled");
  const teacher = s.teachers.find((t) => t.id === live.teacherId);
  const school = s.schools.find((x) => x.id === live.schoolId);
  const recipients = users.flatMap((u) => (u.emailNotifications !== false && u.email && EMAIL_RE.test(u.email) ? [{ ...u, email: u.email }] : []));
  const sentAt = new Date().toISOString();
  s.insertMany(
    "emails",
    recipients.map((u) => ({
      id: uid("eml"),
      userId: u.id,
      schoolId: live.schoolId,
      to: u.email,
      subject: `Live now: ${course.title} — ${live.title}`,
      body: `Hi ${u.name.split(" ")[0]},\n\n${teacher ? `${teacher.title} ${teacher.lastName}` : "Your teacher"} has started the live class "${live.title}" for ${course.title}${school ? ` at ${school.name}` : ""}.\n\nJoin now: ${href}\n\nYou're receiving this because email alerts are on. You can turn them off under Preferences.`,
      kind: "live_starting" as const,
      href,
      sentAt,
    })),
  );
  return { notified: users.length, emailed: recipients.length };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Ends the class and captures attendance from the participants who joined
 * (spec section 40). The recording then enters "processing" (spec section 34).
 */
export function endLive(liveId: ID, attendees: { studentId: ID; segments: LiveSegment[] }[], at?: string): Recording | null {
  return forRunningClass(liveId, () => endLiveNow(liveId, attendees, at));
}

function endLiveNow(liveId: ID, attendees: { studentId: ID; segments: LiveSegment[] }[], at?: string): Recording | null {
  const s = S();
  const live = s.liveSessions.find((l) => l.id === liveId);
  if (!live) return null;
  // Ending twice (the teacher and the automatic end at the same moment) keeps the first.
  if (live.status === "ended") return s.recordings.find((r) => r.id === live.recordingId) ?? null;
  const endedAt = at ?? new Date().toISOString();
  const startedAt = live.startedAt ?? endedAt;
  // A break still running when the class ends closes now.
  const pauses = [...(live.pauses ?? []), ...(live.pausedAt ? [{ from: live.pausedAt, to: endedAt }] : [])];
  const pausedSeconds = pauses.reduce((t, p) => t + Math.max(0, Date.parse(p.to) - Date.parse(p.from)), 0) / 1000;
  // Breaks are cut from the recording, so it's only as long as the teaching.
  const durationSeconds = Math.max(60, Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000 - pausedSeconds));
  const recordingId = uid("rec");
  const rec: Recording = { id: recordingId, schoolId: live.schoolId, sessionId: live.sessionId, liveSessionId: liveId, courseId: live.courseId, classId: live.classId, subjectId: live.subjectId, teacherId: live.teacherId, title: live.title, date: startedAt, durationSeconds, sizeMb: Math.max(12, Math.round(durationSeconds * 0.21)), status: "processing", views: 0, url: SAMPLE_VIDEO_URL };
  s.update("liveSessions", liveId, { status: "ended", endedAt, recordingId, pauses, pausedAt: null, pausedUntil: null });
  s.insert("recordings", rec);

  // Every student in the class gets one record. Time students already recorded themselves (leaving
  // and rejoining from their own device) is kept and combined with what the classroom saw.
  const ended = { ...live, pauses, pausedAt: null, startedAt };
  const roster = s.placements.filter((p) => p.classId === live.classId && p.sessionId === live.sessionId);
  const seen = new Map(attendees.map((a) => [a.studentId, a.segments]));
  const rows: AttendanceRecord[] = roster.map((p) => {
    const prior = recordedSegments(S().attendance.find((x) => x.liveSessionId === liveId && x.studentId === p.studentId));
    const all = [...prior, ...(seen.get(p.studentId) ?? [])];
    return { id: uid("att"), ...(all.length ? liveAttendanceRow(ended, p.studentId, all) : { schoolId: live.schoolId, sessionId: live.sessionId, classId: live.classId, studentId: p.studentId, date: startedAt, kind: "live" as const, liveSessionId: liveId, status: "absent" as const }) };
  });
  s.removeWhere("attendance", (x) => x.liveSessionId === liveId);
  s.insertMany("attendance", rows);
  s.audit({ schoolId: live.schoolId, action: "Live class ended", target: live.title, category: "live" });
  return rec;
}

/**
 * When a live class ends by itself (spec section 33.1): its scheduled end, pushed back
 * by any breaks the teacher took and any time they added. It ends then even if the teacher's connection
 * dropped — nobody else ever becomes the host.
 */
export function plannedEnd(live: Pick<LiveSession, "scheduledAt" | "durationMinutes" | "extendedMinutes" | "pauses" | "pausedAt" | "pausedUntil">, now = Date.now()): number {
  const breaks = [...(live.pauses ?? []), ...(live.pausedAt ? [{ from: live.pausedAt, to: new Date(Math.max(now, live.pausedUntil ? Date.parse(live.pausedUntil) : now)).toISOString() }] : [])];
  const breakMs = breaks.reduce((t, b) => t + Math.max(0, Date.parse(b.to) - Date.parse(b.from)), 0);
  return Date.parse(live.scheduledAt) + (live.durationMinutes + (live.extendedMinutes ?? 0)) * 60_000 + breakMs;
}

/**
 * Ends every live class whose time is up (spec section 33.1). In production a server
 * job does this; the prototype runs it from any open page. Attendance already
 * recorded from students' own devices is kept.
 */
export function endOverdueLiveClasses(now = Date.now()) {
  for (const live of S().liveSessions) {
    if (live.status !== "live") continue;
    const end = plannedEnd(live, now);
    if (now >= end) endLive(live.id, [], new Date(end).toISOString());
  }
}

/** One stretch of time a student spent in a live class. */
export type LiveSegment = { joinTime: string; leaveTime: string };

/** Joins stretches that overlap or touch, in time order. */
function mergeSegments(list: LiveSegment[]): LiveSegment[] {
  const sorted = list.filter((x) => Date.parse(x.leaveTime) > Date.parse(x.joinTime)).sort((a, b) => a.joinTime.localeCompare(b.joinTime));
  const out: LiveSegment[] = [];
  for (const x of sorted) {
    const last = out[out.length - 1];
    if (last && Date.parse(x.joinTime) <= Date.parse(last.leaveTime)) {
      if (x.leaveTime > last.leaveTime) last.leaveTime = x.leaveTime;
    } else out.push({ ...x });
  }
  return out;
}

/** The stretches already stored on an attendance record (older records only have first join and last leave). */
function recordedSegments(a: AttendanceRecord | undefined): LiveSegment[] {
  if (!a) return [];
  if (a.segments?.length) return a.segments;
  return a.joinTime && a.leaveTime ? [{ joinTime: a.joinTime, leaveTime: a.leaveTime }] : [];
}

/**
 * A student's live-class attendance from every stretch they were in the room
 * (spec section 40): leaving and rejoining keeps each stretch. Join time is the first
 * join and leave time the last leave; minutes count only time actually in the
 * room, with breaks left out; lateness is judged on the first join.
 */
function liveAttendanceRow(live: Pick<LiveSession, "id" | "schoolId" | "sessionId" | "classId" | "startedAt" | "pauses" | "pausedAt">, studentId: ID, segments: LiveSegment[]): Omit<AttendanceRecord, "id"> {
  const now = new Date().toISOString();
  const pauses = [...(live.pauses ?? []), ...(live.pausedAt ? [{ from: live.pausedAt, to: now }] : [])];
  const merged = mergeSegments(segments);
  const first = merged[0]!.joinTime;
  const last = merged[merged.length - 1]!.leaveTime;
  const startedAt = live.startedAt ?? first;
  const inClassMs = merged.flatMap((x) => withoutPauses(x.joinTime, x.leaveTime, pauses)).reduce((t, x) => t + Date.parse(x.leaveTime) - Date.parse(x.joinTime), 0);
  const late = Date.parse(first) - Date.parse(startedAt) - pausedBefore(first, pauses) > 10 * 60000;
  return { schoolId: live.schoolId, sessionId: live.sessionId, classId: live.classId, studentId, date: startedAt, kind: "live", liveSessionId: live.id, joinTime: first, leaveTime: last, durationMinutes: Math.max(1, Math.round(inClassMs / 60000)), segments: merged, status: late ? "late" : "present" };
}

/**
 * Adds a stretch a student spent in a live class to their attendance — when
 * they leave, or when the class ends while they're still in it (spec section 40).
 */
export function addLiveAttendance(liveId: ID, studentId: ID, segment: LiveSegment) {
  const s = S();
  const live = s.liveSessions.find((l) => l.id === liveId);
  if (!live) return;
  const existing = s.attendance.find((a) => a.liveSessionId === liveId && a.studentId === studentId);
  const row = liveAttendanceRow(live, studentId, [...recordedSegments(existing), segment]);
  // A student still in class when it ends reports their stretch just after.
  forRunningClass(liveId, () => (existing ? s.update("attendance", existing.id, row) : s.insert("attendance", { id: uid("att"), ...row })), ["ended"]);
}

/** The parts of [from, to] outside the breaks. */
function withoutPauses(from: string, to: string, pauses: { from: string; to: string }[]) {
  let parts = [{ a: Date.parse(from), b: Date.parse(to) }];
  for (const p of pauses) {
    const pa = Date.parse(p.from);
    const pb = Date.parse(p.to);
    parts = parts.flatMap((x) => (pb <= x.a || pa >= x.b ? [x] : [...(pa > x.a ? [{ a: x.a, b: pa }] : []), ...(pb < x.b ? [{ a: pb, b: x.b }] : [])]));
  }
  return parts.filter((x) => x.b - x.a >= 1000).map((x) => ({ joinTime: new Date(x.a).toISOString(), leaveTime: new Date(x.b).toISOString() }));
}

/** Break time before a moment — so joining during or after a break isn't counted as late. */
const pausedBefore = (at: string, pauses: { from: string; to: string }[]) => pauses.reduce((t, p) => t + Math.max(0, Math.min(Date.parse(p.to), Date.parse(at)) - Date.parse(p.from)), 0);

/** Pauses the class for a break (spec section 32): recording and attendance minutes stop until it resumes. */
export function pauseLive(liveId: ID, minutes: number) {
  const now = Date.now();
  forRunningClass(liveId, () => S().update("liveSessions", liveId, { pausedAt: new Date(now).toISOString(), pausedUntil: new Date(now + minutes * 60_000).toISOString() }));
}

export function resumeLive(liveId: ID) {
  const live = S().liveSessions.find((l) => l.id === liveId);
  if (!live?.pausedAt) return;
  const pausedAt = live.pausedAt;
  forRunningClass(liveId, () => S().update("liveSessions", liveId, { pauses: [...(live.pauses ?? []), { from: pausedAt, to: new Date().toISOString() }], pausedAt: null, pausedUntil: null }));
}

/** The teacher adds time before the class ends by itself (spec section 33.1). */
export function extendLive(liveId: ID, minutes: number) {
  const live = S().liveSessions.find((l) => l.id === liveId);
  if (live?.status !== "live") return false;
  forRunningClass(liveId, () => S().update("liveSessions", liveId, { extendedMinutes: (live.extendedMinutes ?? 0) + minutes }));
  return true;
}

/**
 * "End and continue later": this sitting becomes Part n and the next part is
 * scheduled with the same title; students are told when it continues.
 */
export function continueLiveLater(liveId: ID, at: string, durationMinutes: number): LiveSession | null {
  const s = S();
  const live = s.liveSessions.find((l) => l.id === liveId);
  const course = live && s.courses.find((c) => c.id === live.courseId);
  if (!live || !course) return null;
  const base = live.title.replace(/\s*\(Part \d+\)$/, "");
  const part = live.part ?? 1;
  const next: LiveSession = {
    id: uid("live"),
    schoolId: live.schoolId,
    sessionId: live.sessionId,
    courseId: live.courseId,
    subjectId: live.subjectId,
    classId: live.classId,
    teacherId: live.teacherId,
    title: `${base} (Part ${part + 1})`,
    scheduledAt: at,
    durationMinutes,
    status: "scheduled",
    waitingRoom: live.waitingRoom,
    controls: live.controls,
    removedUserIds: live.removedUserIds,
    part: part + 1,
    continuationOf: live.id,
  };
  s.insert("liveSessions", next);
  s.update("liveSessions", liveId, { part, title: live.part ? live.title : `${base} (Part ${part})`, continuedBy: next.id });
  const when = new Date(at).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  notifyCourseStudents(course, { kind: "live_upcoming", title: `${base} continues ${when}`, body: `Part ${part + 1} of ${course.title}: ${base} is scheduled for ${when}.`, href: `/classroom/${next.id}/lobby` });
  s.audit({ schoolId: live.schoolId, action: "Live class continued later", target: `${base}: part ${part + 1} on ${when}`, category: "live" });
  return next;
}

/** Saves a flip chart for reuse, or updates one the teacher opened (spec section 32). */
export function saveFlipChart(input: { id?: ID; title: string; pages: BoardPage[]; subjectId?: ID; sourceLiveId?: ID }): FlipChart | null {
  const s = S();
  const me = s.users.find((u) => u.id === s.userId);
  if (!me?.schoolId) return null;
  const now = new Date().toISOString();
  const pages = input.pages.filter(pageHasContent);
  const existing = input.id ? s.flipCharts.find((f) => f.id === input.id && f.ownerUserId === me.id) : undefined;
  if (existing) {
    const updated = { ...existing, title: input.title.trim(), pages, subjectId: input.subjectId ?? existing.subjectId, sourceLiveId: input.sourceLiveId ?? existing.sourceLiveId, updatedAt: now };
    s.update("flipCharts", existing.id, updated);
    return updated;
  }
  const chart: FlipChart = { id: uid("flip"), schoolId: me.schoolId, ownerUserId: me.id, title: input.title.trim(), subjectId: input.subjectId, pages, sourceLiveId: input.sourceLiveId, createdAt: now, updatedAt: now };
  s.insert("flipCharts", chart);
  s.audit({ schoolId: me.schoolId, action: "Flip chart saved", target: `${chart.title} (${pages.length} page${pages.length === 1 ? "" : "s"})`, category: "live" });
  return chart;
}

export function duplicateFlipChart(id: ID): FlipChart | null {
  const f = S().flipCharts.find((x) => x.id === id);
  if (!f) return null;
  const now = new Date().toISOString();
  const copy: FlipChart = { ...f, id: uid("flip"), title: `${f.title} (copy)`, pages: f.pages.map((p) => ({ id: uid("pg"), strokes: p.strokes.map((x) => ({ ...x, id: uid("stk") })) })), createdAt: now, updatedAt: now };
  S().insert("flipCharts", copy);
  return copy;
}

/** Adds board page images to a course's latest module, e.g. from a saved flip chart. */
export function addBoardImagesToCourse(courseId: ID, title: string, images: string[]): number {
  const s = S();
  const mod = s.modules.filter((m) => m.courseId === courseId).sort((a, b) => b.order - a.order)[0];
  if (!mod || images.length === 0) return 0;
  const stamp = new Date().toISOString().slice(0, 10);
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "flip-chart";
  s.insertMany(
    "contents",
    images.map((url, i) => ({ id: uid("cnt"), moduleId: mod.id, courseId, type: "document" as const, title: images.length > 1 ? `${title} (page ${i + 1})` : title, description: "Whiteboard pages from a flip chart.", url, fileName: `${slug}-${stamp}-page-${i + 1}.png`, order: 98, published: true, createdAt: new Date().toISOString() })),
  );
  return images.length;
}

/** Records a breakout round for the class report. */
export function recordBreakout(liveId: ID, round: { startedAt: string; endedAt: string; groups: number }) {
  const live = S().liveSessions.find((l) => l.id === liveId);
  if (live) forRunningClass(liveId, () => S().update("liveSessions", liveId, { breakouts: [...(live.breakouts ?? []), round] }));
}

/**
 * Saves a live class's whiteboard pages (PNG data URLs) to the course, in
 * its latest module, so students can look back at them (spec section 32).
 */
export function saveWhiteboardPages(liveId: ID, images: string[], label?: (i: number) => string): number {
  const s = S();
  const live = s.liveSessions.find((l) => l.id === liveId);
  if (!live || images.length === 0) return 0;
  const mod = s.modules.filter((m) => m.courseId === live.courseId).sort((a, b) => b.order - a.order)[0];
  if (!mod) return 0;
  const day = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const stamp = new Date().toISOString().slice(0, 10);
  s.insertMany(
    "contents",
    images.map((url, i) => ({
      id: uid("cnt"),
      moduleId: mod.id,
      courseId: live.courseId,
      type: "document" as const,
      title: label ? `${label(i)} — ${live.title}` : `Whiteboard — ${live.title}${images.length > 1 ? ` (page ${i + 1})` : ""}`,
      description: `From the live class on ${day}.`,
      url,
      fileName: `${label ? label(i).toLowerCase().replace(/[^a-z0-9]+/g, "-") : "whiteboard"}-${stamp}-page-${i + 1}.png`,
      refId: liveId,
      order: 98,
      published: true,
      createdAt: new Date().toISOString(),
    })),
  );
  return images.length;
}

/** Recording processing finished: mark ready, attach to the course, notify students (spec sections 33–34). */
export function finalizeRecording(recordingId: ID) {
  // Processing finishes even if the class's session has closed since (spec section 6.5).
  completing(() => finalizeRecordingNow(recordingId));
}

function finalizeRecordingNow(recordingId: ID) {
  const s = S();
  const rec = s.recordings.find((r) => r.id === recordingId);
  if (!rec || rec.status === "ready") return;
  s.update("recordings", recordingId, { status: "ready" });
  const mod = s.modules.filter((m) => m.courseId === rec.courseId).sort((a, b) => b.order - a.order)[0];
  if (mod) {
    s.insert("contents", { id: uid("cnt"), moduleId: mod.id, courseId: rec.courseId, type: "recording", title: `Recording — ${rec.title}`, description: `Live class recorded ${new Date(rec.date).toDateString()}.`, refId: recordingId, url: rec.url, durationMinutes: Math.round(rec.durationSeconds / 60), order: 99, published: true, createdAt: new Date().toISOString() });
  }
  const course = s.courses.find((c) => c.id === rec.courseId);
  if (course) notifyCourseStudents(course, { kind: "recording", title: "Recording available", body: `${rec.title} (${course.title}) is ready to watch.`, href: `/recordings/${recordingId}` });
  s.audit({ schoolId: rec.schoolId, action: "Recording created", target: rec.title, category: "live" });
}
