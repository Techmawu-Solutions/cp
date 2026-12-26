import { COMPLETE_DIGITS, examNumberOf, fullExamNumber } from "@/lib/exam-number";
import { countryIdOf } from "@/lib/data/geography";
import type { DB } from "@/lib/data/seed";
import { pupilKey } from "@/lib/students";
import type { ID, School, Student, User } from "@/lib/types";

/**
 * One student, one account (spec section 10.1.1; cpback VacationAccounts and
 * LinkVacationAccount, whose rules these copy for the demo).
 *
 * A student who joined Vacation Classes on their own may later be added by
 * their school. When the whole index number, the name and the date of birth
 * all agree, the school's record goes on the account they have. Anything less
 * is only a hint, and the student joins the two by signing in to both.
 */
type People = Pick<User, "id" | "schoolId" | "status" | "email">;
type Schools = (Pick<School, "id"> & Partial<Pick<School, "kind" | "countryId" | "regionId">>)[];

export interface Person {
  /** 12 digits, or 14; empty when there is none. */
  index: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  guardianPhone: string;
  email: string;
}

export interface FoundAccount {
  /** The account that is certainly theirs. */
  userId?: ID;
  /** There may be one. */
  maybe: boolean;
  /** The email given is some other Vacation Classes account's. */
  email: boolean;
}

const country = (s: Schools[number] | undefined) => (s ? countryIdOf({ countryId: s.countryId, regionId: s.regionId ?? "" }) : undefined);

/** Records in Vacation Classes whose account belongs to no school yet. */
export function unclaimedVacationRecords(students: Student[], users: People[], schools: Schools): { student: Student; user: People }[] {
  const vacation = new Set(schools.filter((s) => s.kind === "vacation").map((s) => s.id));
  const atSchool = new Set(students.filter((s) => !vacation.has(s.schoolId)).map((s) => s.userId));
  const userOf = new Map(users.map((u) => [u.id, u]));
  return students.flatMap((student) => {
    const user = userOf.get(student.userId);
    return vacation.has(student.schoolId) && user && user.schoolId === student.schoolId && user.status !== "disabled" && !atSchool.has(user.id) ? [{ student, user }] : [];
  });
}

/** For each person a school adds, the Vacation Classes account they have or may have. */
export function findVacationAccounts(people: Person[], schoolId: ID, db: { students: Student[]; users: People[]; schools: Schools }): FoundAccount[] {
  const school = db.schools.find((s) => s.id === schoolId);
  if (school?.kind === "vacation") return people.map(() => ({ maybe: false, email: false }));
  const unclaimed = unclaimedVacationRecords(db.students, db.users, db.schools);
  const byIndex = new Map<string, Student[]>();
  for (const { student: s } of unclaimed) {
    if (!s.jhsIndexNumber || country(db.schools.find((x) => x.id === s.schoolId)) !== country(school)) continue;
    const whole = fullExamNumber(s.jhsIndexNumber, s.admissionYear)!;
    byIndex.set(whole, [...(byIndex.get(whole) ?? []), s]);
  }
  const alike = new Set(unclaimed.map(({ student }) => pupilKey(student)).filter(Boolean));
  const emails = new Map(unclaimed.flatMap(({ user }) => (user.email ? [[user.email.toLowerCase(), user.id] as const] : [])));
  // The guardian's phone isn't compared: parents often give the school and Vacation Classes different ones.
  const identity = (p: Pick<Person, "firstName" | "lastName" | "dateOfBirth">) => pupilKey({ firstName: p.firstName, lastName: p.lastName, dateOfBirth: p.dateOfBirth, guardianPhone: "000000000" });
  return people.map((p) => {
    const sameNumber = p.index ? (byIndex.get(p.index) ?? []) : [];
    const mine = identity(p);
    const certain = sameNumber.filter((s) => mine && identity(s) === mine);
    const userId = certain.length === 1 ? certain[0]!.userId : undefined;
    const owner = emails.get(p.email.trim().toLowerCase());
    return { userId, maybe: !userId && (sameNumber.length > 0 || alike.has(pupilKey(p) ?? "")), email: !!owner && owner !== userId };
  });
}

/** Whether this student could have a Vacation Classes account of their own to join with this one. */
export function couldLinkVacation(user: User, students: Student[], schools: School[]): boolean {
  const home = schools.find((s) => s.id === user.schoolId);
  if (user.roleId !== "role_student" || !home || home.kind === "vacation") return false;
  const vacation = schools.filter((s) => s.kind === "vacation");
  const mine = students.filter((s) => s.userId === user.id);
  return mine.some((s) => s.schoolId === home.id && s.status === "active") && !mine.some((s) => vacation.some((v) => v.id === s.schoolId)) && vacation.some((v) => country(v) === country(home));
}

/** The number to read off a student's own profile, with what their country calls it. */
export function ownExamNumber(user: User, students: Student[], schools: School[]): { name: string; value: string } | null {
  const records = students.filter((s) => s.userId === user.id && s.jhsIndexNumber);
  const record = records.find((s) => s.schoolId === user.schoolId) ?? records[0];
  const school = schools.find((s) => s.id === record?.schoolId);
  if (!record || !school) return null;
  const whole = record.indexNumber ?? (school.kind === "vacation" || record.jhsIndexNumber!.length === COMPLETE_DIGITS ? fullExamNumber(record.jhsIndexNumber, record.admissionYear)! : record.jhsIndexNumber!);
  return { name: examNumberOf(country(school), school.examNumberName).name, value: whole };
}

/** Everything of one account given to another, wherever its ID appears. The other account is gone. */
export function joinedAccounts(db: DB, keepId: ID, otherId: ID): Partial<DB> {
  const swap = (v: unknown): unknown => {
    if (v === otherId) return keepId;
    if (Array.isArray(v)) return v.every((x) => typeof x === "string") ? [...new Set(v.map(swap))] : v.map(swap);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k === otherId ? keepId : k, swap(x)]));
    return v;
  };
  const patch: Record<string, unknown> = {};
  for (const [key, list] of Object.entries(db)) {
    if (!Array.isArray(list) || key === "users" || key === "activationCodes") continue;
    if (list.some((row) => JSON.stringify(row).includes(`"${otherId}"`))) patch[key] = list.map((row) => (JSON.stringify(row).includes(`"${otherId}"`) ? swap(row) : row));
  }
  const other = db.users.find((u) => u.id === otherId)!;
  patch.users = db.users.flatMap((u) =>
    u.id === otherId
      ? []
      : u.id === keepId
        ? [{ ...u, email: u.email ?? other.email, phone: u.phone || other.phone, avatarUrl: u.avatarUrl ?? other.avatarUrl, vacationLinkAsked: true, formerUsernames: [...(u.formerUsernames ?? []), ...(other.formerUsernames ?? []), ...(other.username ? [other.username] : [])] }]
        : [u],
  );
  patch.activationCodes = db.activationCodes.filter((c) => c.userId !== otherId);
  patch.passwords = Object.fromEntries(Object.entries(db.passwords).filter(([id]) => id !== otherId));
  return patch as Partial<DB>;
}
