"use client";

import { examNumberOf } from "@/lib/exam-number";
import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { useUi } from "@/lib/ui-store";
import { useTenant } from "@/lib/session";
import { COUNTRIES, DEFAULT_COUNTRY, countryById, countryIdOf, districtsOf, regionsOf } from "@/lib/data/geography";
import { suggestYear } from "@/lib/academic-year";
import { uid } from "@/lib/helpers";
import { nameFields } from "@/lib/names";
import { AVATAR_COLORS } from "@/lib/helpers";
import { groupName } from "@/lib/teaching-groups";
import { assignTeacher, enroll, requirePlatformWide, settleGroups } from "@/lib/actions";
import { examAnswers, nextStudentNumbers } from "@/lib/students";
import type { DB } from "@/lib/data/seed";
import { categoryOfLevel } from "@/lib/promotion";
import { classWithRoom, firstClasses } from "@/lib/vacation-overflow";
import { addedTotal, chargedMajor, planFor, selection, shortText, type BundlePlan } from "@/lib/vacation-rules";
import { chooseCountry, countryOfTimeZone, visitorTimeZone } from "@/lib/visitor-country";
import { cleanCode, randomCode, type ReferralAnswers } from "@/lib/referrals";
import type { AcademicSession, Country, Gender, ID, PaymentMethod, PlatformSettings, Programme, School, SchoolClass, SchoolType, Student, VacationReferralCode, VacationRegistration } from "@/lib/types";

/**
 * Vacation Classes (spec section 49.1): pricing, bundles, paid registration and
 * teacher matching. The vacation workspace is an ordinary tenant, so once a
 * student is paid and enrolled every LMS feature works unchanged.
 *
 * It runs per country (spec section 49.1.0): the platform administrator turns it
 * on for a country, which gets its own vacation workspace (its own batches,
 * prices in its currency, coordinators and teachers). Turning it off takes the
 * country off the public page and stops new registrations; batches already paid
 * for run to the end and nothing is deleted.
 */

const S = () => useStore.getState();

/** Why money is going back, and how far it has got (spec section 49.1.4.3). */
export const REFUND_REASON: Record<string, string> = { granted: "Refund", duplicate: "Refund of a second payment", late: "Refund of a late payment" };
export const REFUND_STATE: Record<string, string> = { processing: "on its way", completed: "paid back", failed: "failed", manual: "to be paid back by hand" };

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  momo_mtn: "MTN Mobile Money",
  momo_telecel: "Telecel Cash",
  momo_airteltigo: "AirtelTigo Money",
  mpesa: "M-Pesa",
  emola: "e-Mola",
  mkesh: "mKesh",
  card: "Debit / credit card",
  cash: "Cash (recorded by coordinator)",
};

/** The ways to pay in a country: its mobile money first, then a card. Cash is recorded by a coordinator. */
const MOBILE_MONEY: Record<ID, PaymentMethod[]> = { gh: ["momo_mtn", "momo_telecel", "momo_airteltigo"], mz: ["mpesa", "emola", "mkesh"] };
export const paymentMethodsFor = (countryId: ID): PaymentMethod[] => [...(MOBILE_MONEY[countryId] ?? []), "card"];
export const isMobileMoney = (m: PaymentMethod) => m !== "card" && m !== "cash";

/** A mobile money number in the country's own form: 024 123 4567 in Ghana, 84 123 4567 in Mozambique. */
export function momoNumberOk(country: Country, value: string) {
  let d = value.replace(/[\s-]/g, "");
  if (d.startsWith(country.dialCode)) d = d.slice(country.dialCode.length);
  else if (country.trunkZero) {
    if (!d.startsWith("0")) return false;
    d = d.slice(1);
  }
  return /^\d+$/.test(d) && d.length >= country.phoneDigits[0] && d.length <= country.phoneDigits[1];
}

/** An amount in a currency, e.g. "GHS 1,200" or "GHS 102.50": two decimals unless it is whole. */
export const fmtMoney = (n: number, currency = "GHS") => `${currency} ${new Intl.NumberFormat("en-GH", { minimumFractionDigits: Math.round(n * 100) % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(n)}`;
/** Formats amounts in the currency of a vacation workspace's country; `.currency` is the code, e.g. "MZN". */
export const moneyOf = (school: Pick<School, "countryId" | "regionId"> | null | undefined) => {
  const currency = (school && countryById(countryIdOf(school))?.currency) || "GHS";
  return Object.assign((n: number) => fmtMoney(n, currency), { currency });
};

/** Countries where Vacation Classes run (spec section 49.1.0). */
export const vacationCountryIds = (settings: Pick<PlatformSettings, "vacationCountries">): ID[] => settings.vacationCountries ?? [DEFAULT_COUNTRY];
export const vacationRunsIn = (settings: Pick<PlatformSettings, "vacationCountries">, countryId: ID) => vacationCountryIds(settings).includes(countryId);

/** Formats amounts in the current vacation workspace's currency. */
export function useVacationMoney() {
  const { school } = useTenant();
  return useMemo(() => moneyOf(school), [school]);
}

/** What a vacation workspace is called in the app: "Vacation Classes · Ghana". */
export const vacationLabel = (school: Pick<School, "countryId" | "regionId">) => `Vacation Classes · ${countryById(countryIdOf(school))?.name ?? ""}`;

/** A country's vacation workspace, whether or not it runs there now. */
export function vacationSchool(db: Pick<DB, "schools">, countryId: ID = DEFAULT_COUNTRY): School | undefined {
  return db.schools.find((s) => s.kind === "vacation" && countryIdOf(s) === countryId);
}

export const vacationSchools = (db: Pick<DB, "schools">) => db.schools.filter((s) => s.kind === "vacation");

/** The vacation workspace a batch (session) belongs to. */
export function vacationSchoolOfSession(db: Pick<DB, "schools" | "academicSessions">, sessionId: ID): School | undefined {
  const schoolId = db.academicSessions.find((x) => x.id === sessionId)?.schoolId;
  return db.schools.find((s) => s.id === schoolId && s.kind === "vacation");
}

/**
 * The country the public Vacation Classes pages show: the one the visitor picked,
 * else their own school's country, the one they are in, or the first where it
 * runs. Only countries where it runs are offered.
 */
export function useVacationCountry(): { country: Country | undefined; countries: Country[]; pick: (id: ID) => void } {
  const settings = useStore((s) => s.settings);
  const userId = useStore((s) => s.userId);
  const users = useStore((s) => s.users);
  const schools = useStore((s) => s.schools);
  const picked = useUi((s) => s.vacationCountry);
  const pick = useUi((s) => s.setVacationCountry);
  return useMemo(() => {
    const on = vacationCountryIds(settings);
    const countries = COUNTRIES.filter((c) => on.includes(c.id));
    const home = schools.find((s) => s.id === users.find((u) => u.id === userId)?.schoolId);
    const mine = home ? countryIdOf(home) : undefined;
    return { country: chooseCountry(countries, [picked, mine, countryOfTimeZone(visitorTimeZone())]), countries, pick };
  }, [settings, userId, users, schools, picked, pick]);
}

/**
 * Turns Vacation Classes on or off in a country (Super Administrator only; it
 * decides what the platform sells there). Turning it on the first time creates
 * the country's vacation workspace with the current academic year; a
 * coordinator is then added to it under Users.
 */
export function setVacationCountry(countryId: ID, on: boolean): School | undefined {
  requirePlatformWide();
  const s = S();
  const country = countryById(countryId);
  if (!country) return undefined;
  const ids = vacationCountryIds(s.settings);
  s.updateSettings({ vacationCountries: on ? [...new Set([...ids, countryId])] : ids.filter((x) => x !== countryId) });
  let school = vacationSchool(s, countryId);
  if (on && !school) {
    const region = regionsOf(countryId)[0];
    const district = region ? districtsOf(region.id)[0] : undefined;
    if (!region || !district) throw new Error(`${country.name} has no regions yet.`);
    const now = new Date();
    const startYear = country.calendarYear ? now.getFullYear() : now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
    const year = suggestYear(startYear, "vacation", country.calendarYear);
    school = {
      id: uid("sch"),
      kind: "vacation",
      countryId,
      guardianAlerts: { enabled: true, lateAfterMinutes: 10, awayMinutes: 5 },
      name: `Katon360 Classroom Vacation Classes ${country.name}`,
      shortName: `EVC ${country.code}`,
      // Students come from basic schools, JHS and SHS alike (spec section 49.1).
      categories: ["Primary", "JHS", "SHS"],
      ownership: "private",
      waecCode: "",
      emisCode: "",
      regionId: region.id,
      districtId: district.id,
      address: "Online — live virtual classes",
      phone: "",
      email: `vacation.${country.code.toLowerCase()}@katon360classroom.com`,
      logoColor: "#ea580c",
      status: "active",
      dateOnboarded: now.toISOString(),
      sessionStructure: "vacation",
      stats: { students: 0, teachers: 0, activeStudents: 0, activeTeachers: 0, liveClasses: 0, assignments: 0, quizzes: 0, engagement: 0 },
    };
    s.insert("schools", school);
    s.insert("academicYears", { id: uid("ay"), schoolId: school.id, name: year.name, startDate: year.startDate, endDate: year.endDate });
  }
  s.audit({ schoolId: null, action: on ? "Vacation Classes turned on" : "Vacation Classes turned off", target: country.name, category: "school" });
  return school;
}

/** What applicants to a class choose from: nothing for Basic and JHS, or for a class kept for one programme (cpback VacationProgrammes). */
export function programmesFor(db: Pick<DB, "programmes" | "schools">, cls: SchoolClass): Programme[] {
  const school = db.schools.find((s) => s.id === cls.schoolId);
  if (!school || !db.programmes.find((p) => p.id === cls.programmeId)?.coversAll || categoryOfLevel(school, cls.level) !== "SHS") return [];
  return db.programmes.filter((p) => p.sessionId === cls.sessionId && !p.coversAll && p.status === "active" && (!cls.programmeIds?.length || cls.programmeIds.includes(p.id))).sort((a, b) => a.name.localeCompare(b.name));
}

/** The programme kept on a registration, or an error the student can act on. */
function chosenProgramme(db: Pick<DB, "programmes" | "schools" | "classes">, classId: ID, programmeId: ID | undefined): ID | undefined {
  const cls = db.classes.find((c) => c.id === classId);
  const choices = cls ? programmesFor(db, cls) : [];
  if (choices.length === 0) return undefined;
  if (!programmeId) throw new Error("Choose your programme.");
  if (!choices.some((p) => p.id === programmeId)) throw new Error("Choose one of the programmes for this year group.");
  return programmeId;
}

/** The coordinator fills in or corrects a student's programme. The price doesn't change. */
export function setRegistrationProgramme(regId: ID, programmeId: ID | undefined) {
  const s = S();
  const reg = s.vacationRegistrations.find((r) => r.id === regId);
  if (!reg) return;
  s.update("vacationRegistrations", regId, { programmeId });
  settleGroups(reg.sessionId, [reg.studentId]);
  s.audit({ schoolId: vacationSchoolOfSession(s, reg.sessionId)?.id ?? null, action: "Vacation programme changed", target: s.users.find((u) => u.id === reg.userId)?.name ?? regId, category: "user" });
}

/** A batch's subject fees as families pay them: with its markup (spec section 49.1.3). */
function chargedPrices(db: Pick<DB, "vacationPrices" | "academicSessions">, sessionId: ID | undefined): DB["vacationPrices"] {
  const batch = db.academicSessions.find((x) => x.id === sessionId)?.batch;
  const markup = batch?.markupPercent ?? 0;
  return offeredPrices(
    db.vacationPrices.filter((p) => p.sessionId === sessionId),
    batch?.priceBy === "bundle",
  ).map((p) => ({ ...p, fee: chargedMajor(p.fee, markup), surcharge: chargedMajor(p.surcharge ?? 0, markup) }));
}

/** A paid subject without a fee isn't on offer while the batch charges by subject (cpback VacationPrice::offered). */
export const offeredPrices = (prices: DB["vacationPrices"], byNumber: boolean) => prices.filter((p) => byNumber || p.free !== false || p.fee > 0);

/** The prices by number of subjects as families pay them, or none when the batch charges by subject (spec section 49.1.3). */
export function chargedPlans(db: Pick<DB, "academicSessions">, sessionId: ID | undefined): BundlePlan[] {
  const batch = db.academicSessions.find((x) => x.id === sessionId)?.batch;
  if (batch?.priceBy !== "bundle") return [];
  const pay = (n: number) => chargedMajor(n, batch.markupPercent ?? 0);
  return (batch.bundlePlans ?? []).map((p) => ({ ...p, extra: pay(p.extra), sizes: p.sizes.map((x) => ({ ...x, price: pay(x.price) })) }));
}

/** Everything the landing page and registration flow need about the open vacation session. */
export function useVacationCatalogue(countryId: ID | undefined, preferSessionId?: string) {
  const db = useStore();
  return useMemo(() => {
    const school = countryId && vacationRunsIn(db.settings, countryId) ? vacationSchool(db, countryId) : undefined;
    const sessions = db.academicSessions.filter((s) => s.schoolId === school?.id && s.status !== "closed").sort((a, b) => a.startDate.localeCompare(b.startDate));
    const session = sessions.find((s) => s.id === preferSessionId) ?? sessions.find((s) => db.vacationBundles.some((b) => b.sessionId === s.id && !b.deletedAt)) ?? sessions[0];
    const classes = firstClasses(db.classes).filter((c) => c.sessionId === session?.id).sort((a, b) => a.name.localeCompare(b.name));
    const subjects = db.subjects.filter((x) => x.sessionId === session?.id);
    const prices = chargedPrices(db, session?.id);
    // Priced by the number of subjects, there are no set bundles.
    const plans = chargedPlans(db, session?.id);
    const bundles = plans.length ? [] : db.vacationBundles.filter((b) => b.sessionId === session?.id && b.active && !b.deletedAt);
    const priceOf = (subjectId: ID) => prices.find((p) => p.subjectId === subjectId)?.fee ?? 0;
    const subjectsFor = (classId: ID) => subjects.filter((x) => prices.some((p) => p.subjectId === x.id && (p.classIds.length === 0 || p.classIds.includes(classId))));
    const bundlesFor = (classId: ID) => bundles.filter((b) => b.classIds.length === 0 || b.classIds.includes(classId));
    const teachers = batchTeachers(db, school?.id, session);
    return { school, session, sessions, classes, subjects, prices, plans, bundles, priceOf, subjectsFor, bundlesFor, programmesFor: (c: SchoolClass) => programmesFor(db, c), money: moneyOf(school), teachers };
  }, [db, countryId, preferSessionId]);
}

/** The batch's teachers for the public page (spec section 49.1.5), unless the coordinator hides them. No contact details are used. */
export function batchTeachers(db: Pick<DB, "teachers" | "teachingAssignments" | "subjects">, schoolId: ID | undefined, session: AcademicSession | undefined) {
  const assigned = !session || session.batch?.showTeachers === false ? [] : db.teachingAssignments.filter((a) => a.sessionId === session.id);
  return db.teachers
    .filter((t) => t.schoolId === schoolId && t.status === "active" && assigned.some((a) => a.teacherId === t.id))
    .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
    .map((t) => ({ ...t, subjects: [...new Set(assigned.filter((a) => a.teacherId === t.id).map((a) => db.subjects.find((x) => x.id === a.subjectId)?.name ?? ""))].filter(Boolean).sort() }));
}

/**
 * The price of a bundle or a list of subjects (spec section 49.1.3). A bundle
 * costs the sum of its subjects' fees, each with the batch's markup. With a class, the class's compulsory
 * subjects are added, and `short` says how many more subjects the batch's
 * minimum needs (lib/vacation-rules.ts, the same rules as cpback).
 */
export function quote(db: Pick<DB, "vacationBundles" | "vacationPrices" | "academicSessions" | "classes">, pick: { bundleId?: ID; subjectIds: ID[]; classId?: ID; skip?: Set<ID> }) {
  const bundle = db.vacationBundles.find((b) => b.id === pick.bundleId);
  const sessionId = bundle?.sessionId ?? db.classes.find((c) => c.id === pick.classId)?.sessionId ?? db.vacationPrices.find((p) => pick.subjectIds.includes(p.subjectId))?.sessionId;
  const prices = chargedPrices(db, sessionId);
  const minSubjects = db.academicSessions.find((x) => x.id === sessionId)?.batch?.minSubjects ?? 1;
  const cls = db.classes.find((c) => c.id === pick.classId);
  const plan = bundle ? undefined : planFor(chargedPlans(db, sessionId), cls?.overflowOf ?? cls?.id ?? "");
  const sel = selection({ prices, classId: pick.classId ?? "", bundleSubjectIds: bundle ? bundle.subjectIds : null, picked: pick.subjectIds, minSubjects, skip: pick.skip, plan });
  return { total: sel.total, full: sel.total, saving: 0, subjectIds: sel.subjectIds, extraIds: sel.extraIds, compulsoryIds: sel.compulsoryIds, bundleTotal: sel.bundleTotal, priced: sel.priced, short: sel.short, minSubjects };
}

/** The student's home record (from their school) used to prefill registration for existing users. */
export function homeProfile(db: DB, userId: ID) {
  const user = db.users.find((u) => u.id === userId);
  const student = db.students.find((s) => s.userId === userId && s.schoolId === user?.schoolId) ?? db.students.find((s) => s.userId === userId);
  const school = db.schools.find((s) => s.id === user?.schoolId);
  const cls = student ? db.classes.find((c) => c.id === db.placements.find((p) => p.studentId === student.id && db.academicSessions.find((x) => x.id === p.sessionId)?.status === "active")?.classId) : undefined;
  return { user, student, school, className: cls?.name, level: cls?.level };
}

export interface NewStudentInput {
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: Gender;
  email: string;
  phone: string;
  dateOfBirth: string;
  /** Name of the current school, picked from the platform's list (spec section 49.1.4). */
  currentSchool: string;
  currentSchoolId?: ID;
  /** The junior high exam number, if they have it (lib/exam-number.ts). */
  jhsIndexNumber?: string;
  /** The year they were admitted to senior high in Ghana, which finishes the index number (as typed). */
  admissionYear?: string;
  /** Level of the student's current school: Basic (Primary 1–6), JHS or SHS. */
  currentSchoolType?: SchoolType;
  guardianName: string;
  guardianPhone: string;
  password: string;
}

/** The code when it can be used at this Vacation Classes, however it was typed (spec section 49.1.4.6). */
export const findReferralCode = (codes: VacationReferralCode[], schoolId: ID | undefined, typed: string) => codes.find((c) => c.schoolId === schoolId && c.active && c.code === cleanCode(typed));

/** A placed student's own code, made with their place. */
function giveReferralCode(schoolId: ID, userId: ID) {
  const s = S();
  if (!s.vacationReferralCodes.some((c) => c.schoolId === schoolId && c.userId === userId)) s.insert("vacationReferralCodes", { id: uid("vref"), schoolId, code: randomCode(), userId, active: true, createdAt: new Date().toISOString() });
}

/** What a student with a place sees: their code and how many it brought. */
export function myReferral(db: Pick<DB, "vacationReferralCodes" | "vacationRegistrations" | "schools" | "academicSessions">, reg: VacationRegistration) {
  const school = vacationSchoolOfSession(db, reg.sessionId);
  const mine = reg.status === "paid" ? db.vacationReferralCodes.find((c) => c.schoolId === school?.id && c.userId === reg.userId && c.active) : undefined;
  return mine && school ? { code: mine.code, country: countryById(countryIdOf(school))?.code, joined: db.vacationRegistrations.filter((r) => r.referralCodeId === mine.id && r.status === "paid").length } : null;
}

/** Creates (or reuses) the account and vacation student record, and a registration awaiting payment. */
export function startRegistration(input: { sessionId: ID; classId: ID; programmeId?: ID; bundleId?: ID; subjectIds: ID[]; existingUserId?: ID; newStudent?: NewStudentInput; referral?: ReferralAnswers }): VacationRegistration {
  const s = S();
  const school = vacationSchoolOfSession(s, input.sessionId);
  if (!school) throw new Error("That vacation batch doesn't exist.");
  const country = countryIdOf(school);
  if (!vacationRunsIn(s.settings, country)) throw new Error(`Vacation Classes isn't taking registrations in ${countryById(country)?.name ?? "this country"} right now.`);
  const money = moneyOf(school);
  const programmeId = chosenProgramme(s, input.classId, input.programmeId);
  const referral = input.referral?.code.trim() ? findReferralCode(s.vacationReferralCodes, school.id, input.referral.code) : undefined;
  if (input.referral?.code.trim() && !referral) throw new Error("We don't know this referral code. Check it, or leave it empty.");
  if (referral?.userId && referral.userId === input.existingUserId) throw new Error("This is your own code. Leave it empty, or use the code of the person who told you.");
  let userId = input.existingUserId;
  let source: VacationRegistration["source"] = "existing";
  let homeSchoolId: ID | undefined;
  let homeSchoolName: string | undefined;
  let homeSchoolType: SchoolType | undefined;
  if (!userId && input.newStudent) {
    const n = input.newStudent;
    userId = uid("usr");
    source = "new";
    homeSchoolName = n.currentSchool.trim() || undefined;
    homeSchoolType = n.currentSchoolType;
    homeSchoolId = n.currentSchoolId;
    s.insert("users", { id: userId, ...nameFields(n), email: n.email.trim(), phone: n.phone, roleId: "role_student", schoolId: school.id, status: "active", avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]! });
    s.setPassword(userId, n.password);
  } else if (userId) {
    const home = homeProfile(s, userId);
    homeSchoolId = home.school?.kind === "vacation" ? undefined : home.school?.id;
    homeSchoolName = home.school?.kind === "vacation" ? undefined : home.school?.name;
    homeSchoolType = !home.school || home.school.kind === "vacation" ? undefined : (categoryOfLevel(home.school, home.level) ?? home.school.categories.at(-1));
  }
  const user = S().users.find((u) => u.id === userId)!;
  // One vacation student record per person, reused across vacation sessions.
  let student: Student | undefined = S().students.find((x) => x.userId === userId && x.schoolId === school.id);
  if (!student) {
    const home = homeProfile(S(), userId!);
    const n = input.newStudent;
    const examTyped = n ? examAnswers(examNumberOf(country), n.currentSchoolType, n.jhsIndexNumber, n.admissionYear) : {};
    student = {
      id: uid("stu"),
      userId: userId!,
      schoolId: school.id,
      studentNumber: nextStudentNumbers(school, S().students.filter((x) => x.schoolId === school.id), [new Date().getFullYear()])[0]!,
      firstName: n?.firstName ?? home.student?.firstName ?? user.name.split(" ")[0]!,
      middleName: n ? n.middleName : home.student?.middleName,
      lastName: n?.lastName ?? home.student?.lastName ?? user.name.split(" ").slice(1).join(" "),
      gender: n?.gender ?? home.student?.gender ?? "F",
      dateOfBirth: n?.dateOfBirth ?? home.student?.dateOfBirth ?? "",
      guardianName: n?.guardianName ?? home.student?.guardianName ?? "",
      guardianPhone: n?.guardianPhone ?? home.student?.guardianPhone ?? "",
      jhsIndexNumber: n ? examTyped.number : home.student?.jhsIndexNumber,
      // Kept only where it finishes the index number: a JHS admission year would make a wrong one.
      admissionYear: n ? examTyped.admissionYear : home.student?.indexNumber ? home.student.admissionYear : undefined,
      status: "active",
      createdAt: new Date().toISOString(),
    };
    S().insert("students", student);
  }
  const q = quote(S(), { bundleId: input.bundleId, subjectIds: input.subjectIds, classId: input.classId });
  if (q.short > 0) throw new Error(shortText(q.minSubjects, q.short));
  const reg: VacationRegistration = { id: uid("vreg"), sessionId: input.sessionId, userId: userId!, studentId: student.id, classId: input.classId, programmeId, bundleId: input.bundleId, bundleSize: q.priced?.size ?? undefined, subjectIds: q.subjectIds, amount: q.total, status: "awaiting_payment", source, homeSchoolId, homeSchoolName, homeSchoolType, referralCodeId: referral?.id, heardFrom: input.referral?.heardFrom || undefined, heardFromOther: (input.referral?.heardFrom === "other" && input.referral.other.trim()) || undefined, createdAt: new Date().toISOString() };
  S().insert("vacationRegistrations", reg);
  S().audit({ schoolId: school.id, action: "Vacation registration started", target: `${user.name} · ${money(q.total)}`, category: "user" });
  return reg;
}

/** The student's class: the one they are in already, else the chosen one, else the next for the same year group and programme (spec section 49.1.4.2). */
function placeInClass(reg: VacationRegistration, schoolId: ID): ID {
  const s = S();
  let classId = s.placements.find((p) => p.studentId === reg.studentId && p.sessionId === reg.sessionId)?.classId;
  if (!classId) {
    const found = classWithRoom(s, reg.classId, reg.subjectIds, reg.programmeId);
    if ("add" in found) {
      classId = uid("cls");
      s.insert("classes", { ...found.add, id: classId });
      const full = s.classes.find((c) => c.id === reg.classId)?.name;
      // The new group starts with the teachers of the one it continues.
      for (const a of s.teachingAssignments.filter((t) => t.classId === found.add.overflowOf)) {
        const theirs = S().teachingAssignments.filter((t) => t.sessionId === a.sessionId && t.subjectId === a.subjectId && t.teacherId === a.teacherId).map((t) => t.classId);
        assignTeacher(schoolId, a.sessionId, a.subjectId, a.teacherId, [...theirs, classId]);
      }
      for (const g of s.classes.filter((c) => c.groupOf === found.add.overflowOf)) {
        for (const f of g.groupFor ?? []) {
          const teacherId = s.teachingAssignments.find((t) => t.classId === g.id && t.subjectId === f.subjectId)?.teacherId;
          if (teacherId) putInGroup(classId, f.subjectId, f.programmeIds, teacherId);
        }
      }
      s.audit({ schoolId, action: "Class created: another was full", target: `${found.add.name} (after ${full})`, category: "academic" });
      for (const u of s.users.filter((u) => u.schoolId === schoolId && u.roleId === "role_vacation_coordinator")) {
        s.notify({ userId: u.id, schoolId, kind: "system", title: "Vacation Classes: new class added", body: `${full} is full, so ${found.add.name} was added with the same teachers. You can change them in Teacher Matching.`, href: "/school/vacation/matching" });
      }
    } else classId = found.classId;
    s.insert("placements", { id: uid("plc"), schoolId, sessionId: reg.sessionId, studentId: reg.studentId, classId });
  }
  if (classId !== reg.classId) s.update("vacationRegistrations", reg.id, { classId });
  return classId;
}

/** Payment confirmed: place the student, enrol them in their subjects, notify. */
export function confirmPayment(regId: ID, payment: { method: PaymentMethod; phone?: string; last4?: string }) {
  const s = S();
  const reg = s.vacationRegistrations.find((r) => r.id === regId);
  if (!reg || reg.status === "paid") return reg;
  const school = vacationSchoolOfSession(s, reg.sessionId)!;
  const money = moneyOf(school);
  const paidAt = new Date().toISOString();
  const reference = `EVC${Date.now().toString(36).toUpperCase().slice(-7)}`;
  s.update("vacationRegistrations", regId, { status: "paid", payment: { ...payment, reference, paidAt } });
  enroll(school.id, reg.sessionId, placeInClass(reg, school.id), [reg.studentId], reg.subjectIds, true);
  const user = S().users.find((u) => u.id === reg.userId);
  S().notify({ userId: reg.userId, schoolId: null, kind: "system", title: "Vacation Classes: payment received", body: `${money(reg.amount)} received (ref ${reference}). You're enrolled in ${reg.subjectIds.length} subjects.`, href: "/student/dashboard" });
  for (const admin of S().users.filter((u) => u.schoolId === school.id && u.roleId === "role_vacation_coordinator")) {
    S().notify({ userId: admin.id, schoolId: school.id, kind: "system", title: "New paid registration", body: `${user?.name} paid ${money(reg.amount)} (${PAYMENT_LABEL[payment.method]}).`, href: "/school/vacation/registrations" });
  }
  S().audit({ schoolId: school.id, action: "Vacation payment received", target: `${user?.name} · ${money(reg.amount)} · ${reference}`, category: "user" });
  oweVacationIncentives(reg.sessionId, reg.id, reg.studentId, school.id);
  giveReferralCode(school.id, reg.userId);
  return S().vacationRegistrations.find((r) => r.id === regId);
}

/** A choice that costs nothing (free subjects only) needs no payment: the student is placed at once (cpback ConfirmPayment::free). */
export function placeFree(regId: ID) {
  const s = S();
  const reg = s.vacationRegistrations.find((r) => r.id === regId);
  if (!reg || reg.status !== "awaiting_payment" || reg.amount !== 0) return reg;
  const school = vacationSchoolOfSession(s, reg.sessionId)!;
  s.update("vacationRegistrations", regId, { status: "paid" });
  enroll(school.id, reg.sessionId, placeInClass(reg, school.id), [reg.studentId], reg.subjectIds, true);
  const user = S().users.find((u) => u.id === reg.userId);
  S().notify({ userId: reg.userId, schoolId: null, kind: "system", title: "Vacation Classes: you're registered", body: `Nothing to pay. You're enrolled in ${reg.subjectIds.length} subjects.`, href: "/student/dashboard" });
  S().audit({ schoolId: school.id, action: "Vacation registration placed: nothing to pay", target: user?.name ?? regId, category: "user" });
  oweVacationIncentives(reg.sessionId, reg.id, reg.studentId, school.id);
  giveReferralCode(school.id, reg.userId);
  return S().vacationRegistrations.find((r) => r.id === regId);
}

/** The student goes back from payment and changes their choice (cpback ChangeRegistrationChoice): new subjects, new price. */
export function changeRegistrationChoice(regId: ID, input: { classId: ID; programmeId?: ID; bundleId?: ID; subjectIds: ID[] }) {
  const s = S();
  const reg = s.vacationRegistrations.find((r) => r.id === regId);
  if (!reg || reg.status !== "awaiting_payment") throw new Error("This registration can't be changed.");
  const q = quote(s, { bundleId: input.bundleId, subjectIds: input.subjectIds, classId: input.classId });
  if (q.short > 0) throw new Error(shortText(q.minSubjects, q.short));
  s.update("vacationRegistrations", regId, { classId: input.classId, programmeId: chosenProgramme(s, input.classId, input.programmeId), bundleId: input.bundleId, bundleSize: q.priced?.size ?? undefined, subjectIds: q.subjectIds, amount: q.total, createdAt: new Date().toISOString() });
  s.audit({ schoolId: vacationSchoolOfSession(s, reg.sessionId)?.id ?? null, action: "Vacation registration changed", target: s.users.find((u) => u.id === reg.userId)?.name ?? regId, category: "user" });
  return placeFree(regId) ?? S().vacationRegistrations.find((r) => r.id === regId)!;
}

/** What a paid registration can still add, or why nothing can (cpback AddSubjects::offer). A coordinator has until the batch is closed. */
export function addableSubjects(db: Pick<DB, "academicSessions" | "classes" | "vacationPrices" | "enrollments" | "subjects" | "recordings">, reg: VacationRegistration, staff = false) {
  const session = db.academicSessions.find((x) => x.id === reg.sessionId);
  const cls = db.classes.find((c) => c.id === reg.classId);
  const until = session?.endDate ?? "";
  const reason =
    session?.status !== "active"
      ? "This batch has closed, so subjects can't be added."
      : !staff && new Date().toISOString().slice(0, 10) > until
        ? "This batch has ended, so subjects can't be added."
        : reg.status !== "paid"
          ? "Subjects can be added once the registration is paid."
          : null;
  const has = new Set([...reg.subjectIds, ...db.enrollments.filter((e) => e.sessionId === reg.sessionId && e.studentId === reg.studentId).map((e) => e.subjectId)]);
  const offered = cls?.overflowOf ?? reg.classId;
  const plan = planFor(chargedPlans(db, reg.sessionId), offered);
  const free = new Set(db.vacationPrices.filter((p) => p.sessionId === reg.sessionId && p.free).map((p) => p.subjectId));
  return {
    reason,
    until,
    /** Places already paid for; a subject's fee below is what it costs after them. */
    bundle: plan ? { placesLeft: Math.max(0, (reg.bundleSize ?? 0) - reg.subjectIds.filter((id) => !free.has(id)).length), extra: plan.extra } : null,
    recordings: db.recordings.some((r) => r.sessionId === reg.sessionId && r.status === "ready"),
    subjects: reason
      ? []
      : chargedPrices(db, reg.sessionId)
          .filter((p) => !has.has(p.subjectId) && (p.classIds.length === 0 || p.classIds.includes(offered)))
          .flatMap((p) => {
            const subject = db.subjects.find((x) => x.id === p.subjectId);
            return subject ? [{ id: subject.id, name: subject.name, color: subject.color, fee: !plan ? p.fee : p.free ? 0 : plan.extra + (p.surcharge ?? 0), free: p.free, surcharge: plan ? p.surcharge : 0 }] : [];
          })
          .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Adds subjects to a paid registration at their full fee (spec section 49.1.4.8). The place, the first payment and the subjects they have stay. */
export function addSubjects(regId: ID, subjectIds: ID[], payment?: { method: PaymentMethod; phone?: string; last4?: string }, staff = false) {
  const s = S();
  const reg = s.vacationRegistrations.find((r) => r.id === regId);
  if (!reg) throw new Error("This registration can't be changed.");
  const offer = addableSubjects(s, reg, staff);
  if (offer.reason) throw new Error(offer.reason);
  const chosen = offer.subjects.filter((x) => subjectIds.includes(x.id));
  if (chosen.length === 0 || chosen.length !== subjectIds.length) throw new Error("One of those subjects can't be added: it isn't offered to this year group, or the student already has it.");
  const school = vacationSchoolOfSession(s, reg.sessionId)!;
  const amount = offer.bundle ? addedTotal(offer.bundle, chosen) : chosen.reduce((sum, x) => sum + x.fee, 0);
  const now = new Date().toISOString();
  const paid = amount > 0 && payment ? { ...payment, reference: `EVC${Date.now().toString(36).toUpperCase().slice(-7)}`, paidAt: now } : undefined;
  s.update("vacationRegistrations", regId, { subjectIds: [...reg.subjectIds, ...subjectIds], amount: reg.amount + amount, additions: [...(reg.additions ?? []), { id: uid("vadd"), subjectIds, amount, addedAt: now, payment: paid }] });
  enroll(school.id, reg.sessionId, reg.classId, [reg.studentId], subjectIds, true);
  const names = chosen.map((x) => x.name).join(", ");
  S().notify({ userId: reg.userId, schoolId: null, kind: "system", title: "Vacation Classes: subjects added", body: `${names} added to your Vacation Classes.`, href: "/student/dashboard" });
  S().audit({ schoolId: school.id, action: "Vacation subjects added", target: `${s.users.find((u) => u.id === reg.userId)?.name ?? regId} · ${names}`, category: "user" });
}

/** What the place itself cost, and which subjects came with it, without those added since. */
export function firstChoice(reg: VacationRegistration) {
  const added = new Set((reg.additions ?? []).flatMap((a) => a.subjectIds));
  return { amount: reg.amount - (reg.additions ?? []).reduce((sum, a) => sum + a.amount, 0), subjectIds: reg.subjectIds.filter((id) => !added.has(id)) };
}

/** After payment, every active incentive of the batch is owed to that student. */
export function oweVacationIncentives(sessionId: ID, registrationId: ID, studentId: ID, schoolId: ID) {
  const s = S();
  for (const incentive of s.vacationIncentives.filter((i) => i.sessionId === sessionId && i.active)) {
    if (s.vacationIncentiveAwards.some((a) => a.incentiveId === incentive.id && a.registrationId === registrationId)) continue;
    s.insert("vacationIncentiveAwards", { id: uid("vinca"), schoolId, incentiveId: incentive.id, registrationId, studentId, status: "pending", createdAt: new Date().toISOString() });
  }
}

export function cancelRegistration(regId: ID) {
  const s = S();
  const reg = s.vacationRegistrations.find((r) => r.id === regId);
  if (!reg || reg.status !== "awaiting_payment") return;
  s.update("vacationRegistrations", regId, { status: "cancelled" });
  s.audit({ schoolId: vacationSchoolOfSession(s, reg.sessionId)?.id ?? null, action: "Vacation registration cancelled", target: s.users.find((u) => u.id === reg.userId)?.name ?? regId, category: "user" });
}

/** Links a teacher from any school into a vacation workspace under the same account. */
export function linkExistingTeacher(userId: ID, schoolId: ID) {
  const s = S();
  const school = s.schools.find((x) => x.id === schoolId && x.kind === "vacation");
  if (!school) return;
  if (s.teachers.some((t) => t.userId === userId && t.schoolId === school.id)) return;
  const home = s.teachers.find((t) => t.userId === userId);
  if (!home) return;
  const count = s.teachers.filter((t) => t.schoolId === school.id).length + 1;
  s.insert("teachers", { ...home, id: uid("tch"), schoolId: school.id, staffNumber: `EVC-T-${String(count).padStart(3, "0")}`, status: "active" });
  s.audit({ schoolId: school.id, action: "Teacher linked to Vacation Classes", target: `${home.title} ${home.firstName} ${home.lastName}`, category: "user" });
  s.notify({ userId, schoolId: null, kind: "system", title: "Added to Vacation Classes", body: "You can now teach in Vacation Classes. Switch workspace from the sidebar.", href: "/teacher/dashboard" });
}

/** A subject to match: of a year group, or of one of its teaching groups (cpback VacationMatching). */
export interface MatchingRow {
  classId: ID;
  subjectId: ID;
  className: string;
  students: number;
  teacherId?: ID;
  teachingGroup: boolean;
  split: boolean;
  /** Who it is for. In a year group for all programmes: those without a teacher of their own. */
  programmes: { id: ID; name: string; students: number }[];
}

export function matchingRows(db: DB, sessionId: ID): MatchingRow[] {
  const enrolled = db.enrollments.filter((e) => e.sessionId === sessionId);
  const classes = new Map(db.classes.filter((c) => c.sessionId === sessionId).map((c) => [c.id, c]));
  const does = new Map(db.vacationRegistrations.filter((r) => r.sessionId === sessionId).map((r) => [r.studentId, r.programmeId]));
  const keys = new Set([...[...classes.values()].flatMap((c) => (c.groupFor ?? []).map((f) => `${c.id}:${f.subjectId}`)), ...enrolled.map((e) => `${e.classId}:${e.subjectId}`)]);
  return [...keys]
    .flatMap((key): MatchingRow[] => {
      const [classId, subjectId] = key.split(":") as [ID, ID];
      const cls = classes.get(classId);
      if (!cls) return [];
      const here = enrolled.filter((e) => e.classId === classId && e.subjectId === subjectId);
      const count = (id: ID) => here.filter((e) => does.get(e.studentId) === id).length;
      const home = classes.get(cls.groupOf ?? cls.id) ?? cls;
      const own = new Set((cls.groupOf ? [cls] : [...classes.values()].filter((c) => c.groupOf === cls.id)).flatMap((c) => c.groupFor?.filter((f) => f.subjectId === subjectId).flatMap((f) => f.programmeIds) ?? []));
      const programmes = programmesFor(db, home).filter((p) => own.has(p.id) === !!cls.groupOf).map((p) => ({ id: p.id, name: p.name, students: count(p.id) }));
      return [{ classId, subjectId, className: home.name, students: here.length, teacherId: db.teachingAssignments.find((t) => t.classId === classId && t.subjectId === subjectId)?.teacherId, teachingGroup: !!cls.groupOf, split: !cls.groupOf && own.size > 0, programmes }];
    })
    .sort((a, b) => Number(!!a.teacherId) - Number(!!b.teacherId) || a.className.localeCompare(b.className));
}

/** Points programmes to the year group's teaching group for them, made when there is none, and gives it its teacher. */
function putInGroup(classId: ID, subjectId: ID, programmeIds: ID[], teacherId: ID) {
  const s = S();
  const cls = s.classes.find((c) => c.id === classId)!;
  const name = groupName(cls.name, s.programmes.filter((p) => programmeIds.includes(p.id)));
  const there = s.classes.find((c) => c.groupOf === classId && c.name === name);
  const id = there?.id ?? uid("cls");
  const groupFor = [...(there?.groupFor ?? []), { subjectId, programmeIds }];
  if (there) s.update("classes", id, { groupFor });
  else s.insert("classes", { ...cls, id, name, classTeacherId: undefined, overflowOf: undefined, programmeId: programmeIds.length === 1 ? programmeIds[0]! : cls.programmeId, groupOf: classId, groupFor });
  const theirs = S().teachingAssignments.filter((t) => t.sessionId === cls.sessionId && t.subjectId === subjectId && t.teacherId === teacherId).map((t) => t.classId);
  assignTeacher(cls.schoolId, cls.sessionId, subjectId, teacherId, [...theirs, id]);
}

const settleSubject = (cls: SchoolClass, subjectId: ID) =>
  settleGroups(cls.sessionId, S().enrollments.filter((e) => e.sessionId === cls.sessionId && e.subjectId === subjectId).map((e) => e.studentId));

/** Some programmes' students get a teacher of their own for the subject (cpback SplitSubject). */
export function splitSubject(classId: ID, subjectId: ID, programmeIds: ID[], teacherId: ID) {
  const cls = S().classes.find((c) => c.id === classId);
  if (!cls) return;
  putInGroup(classId, subjectId, programmeIds, teacherId);
  settleSubject(cls, subjectId);
}

/** The group's students go back to the year group's teacher. The group's course stays when it has been used. */
export function undoSplit(groupId: ID, subjectId: ID) {
  const s = S();
  const group = s.classes.find((c) => c.id === groupId);
  if (!group?.groupOf) return;
  const groupFor = (group.groupFor ?? []).filter((f) => f.subjectId !== subjectId);
  s.update("classes", groupId, { groupFor });
  settleSubject(group, subjectId);
  s.removeWhere("teachingAssignments", (t) => t.classId === groupId && t.subjectId === subjectId);
  const now = S();
  const course = now.courses.find((c) => c.classId === groupId && c.subjectId === subjectId);
  const used = course && (now.pastEnrollments.some((e) => e.classId === groupId && e.subjectId === subjectId) || now.modules.some((m) => m.courseId === course.id) || now.assessments.some((a) => a.courseId === course.id) || now.liveSessions.some((l) => l.courseId === course.id));
  if (course && !used) now.removeWhere("courses", (c) => c.id === course.id);
  if (groupFor.length === 0 && !used && !S().courses.some((c) => c.classId === groupId)) S().removeWhere("classes", (c) => c.id === groupId);
  S().audit({ schoolId: group.schoolId, action: "Subject no longer split by programme", target: `${s.subjects.find((x) => x.id === subjectId)?.name} (${group.name})`, category: "academic" });
}

/** Teachers ranked for a subject: specialisation match first, then lightest load. */
export function rankTeachers(db: DB, schoolId: ID, sessionId: ID, subjectName: string, subjectCode: string) {
  const load = (tid: ID) => db.teachingAssignments.filter((t) => t.teacherId === tid && t.sessionId === sessionId).length;
  return db.teachers
    .filter((t) => t.schoolId === schoolId && t.status === "active")
    .map((t) => {
      const spec = t.specialization.toLowerCase();
      const match = spec.includes(subjectName.toLowerCase()) || spec.split(/,\s*/).some((x) => x === subjectCode.toLowerCase() || subjectName.toLowerCase().includes(x));
      return { teacher: t, match, load: load(t.id) };
    })
    .sort((a, b) => Number(b.match) - Number(a.match) || a.load - b.load);
}

/** Assigns the best-ranked matching teacher to every unassigned subject × class with students. */
export function autoMatch(schoolId: ID, sessionId: ID): number {
  const s = S();
  const pairs = new Set(s.enrollments.filter((e) => e.schoolId === schoolId && e.sessionId === sessionId).map((e) => `${e.classId}:${e.subjectId}`));
  let matched = 0;
  for (const pair of pairs) {
    const [classId, subjectId] = pair.split(":") as [ID, ID];
    if (S().teachingAssignments.some((t) => t.sessionId === sessionId && t.classId === classId && t.subjectId === subjectId)) continue;
    const subject = S().subjects.find((x) => x.id === subjectId);
    if (!subject) continue;
    const best = rankTeachers(S(), schoolId, sessionId, subject.name, subject.code).find((x) => x.match);
    if (!best) continue;
    const already = S().teachingAssignments.filter((t) => t.sessionId === sessionId && t.subjectId === subjectId && t.teacherId === best.teacher.id).map((t) => t.classId);
    assignTeacher(schoolId, sessionId, subjectId, best.teacher.id, [...already, classId]);
    matched++;
  }
  return matched;
}
