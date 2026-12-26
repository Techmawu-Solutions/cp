import type { ImportIssue } from "@/components/tables/import-wizard";
import { admissionYearProblem, indexNumberOf, knownPupils, pupilKey, takenIndexNumbers, type StudentRules } from "@/lib/students";
import { DEFAULT_COUNTRY } from "@/lib/data/geography";
import { COMPLETE_DIGITS, cleanExamNumber, examNumberProblem } from "@/lib/exam-number";
import { badNames, capitals, importPhone, phoneProblem } from "@/lib/import-text";
import { findVacationAccounts } from "@/lib/vacation-link";
import type { ID, School, Student, User } from "@/lib/types";

/**
 * Bulk student import rules (spec section 23.2). The columns and checks follow
 * the school's level (studentRules). Exam numbers and the school's own IDs are
 * taken where the school has them; a row without them needs enough details to
 * tell the student apart.
 */

export type StudentColumn = "student_number" | "school_system_id" | "first_name" | "middle_name" | "last_name" | "gender" | "date_of_birth" | "admission_year" | "jhs_index_number" | "class" | "guardian_name" | "guardian_phone" | "email";
export type StudentRow = Record<StudentColumn | "index_number", string>;

/** Header names schools commonly use for these columns. */
const ALIASES: Record<string, string[]> = {
  student_number: ["registration_number", "matriculation_number", "matric_no"],
  school_system_id: ["school_id", "school_own_id", "admission_number", "admission_no"],
  jhs_index_number: ["exam_number", "examination_number", "national_exam_number", "bece_examination_number", "candidate_number", "numero_matricule", "matricule", "jhs_index", "jhs_index_no", "bece_index", "bece_index_number", "bece_index_no", "index_no", "jhs_number"],
  admission_year: ["year_of_admission", "admitted", "admission", "year_admitted", "intake_year"],
  date_of_birth: ["dob", "birth_date"],
  first_name: ["firstname", "given_name"],
  middle_name: ["middlename", "other_names", "othernames", "other_name"],
  last_name: ["lastname", "surname", "family_name"],
  guardian_phone: ["guardian_contact", "guardian_phone_number", "parent_phone"],
};

/** A "student ID" is the institution's own number where it is used as the Student ID; elsewhere it can only be the school's own system's. */
export function studentAliases(rules: StudentRules): Record<string, string[]> {
  const key = rules.ownNumber === "none" ? "school_system_id" : "student_number";
  return { ...ALIASES, [key]: [...ALIASES[key]!, "student_id", "student_no"] };
}

/** The columns as our template names them. */
export const studentHeadings = (rules: StudentRules): string[] => studentColumns(rules).map((c) => (c === "jhs_index_number" ? rules.exam.column : c === "school_system_id" ? "school_id" : c));

export function studentColumns(rules: StudentRules): StudentColumn[] {
  return [
    ...(rules.ownNumber !== "none" ? (["student_number"] as const) : []),
    ...(rules.ownId ? (["school_system_id"] as const) : []),
    "first_name",
    "middle_name",
    "last_name",
    "gender",
    "date_of_birth",
    "admission_year",
    ...(rules.jhsIndex !== "none" ? (["jhs_index_number"] as const) : []),
    "class",
    "guardian_name",
    "guardian_phone",
    "email",
  ];
}

/** `hasClasses` is false for a school with no session yet: its pupils are created without a class. */
export function requiredStudentColumns(rules: StudentRules, hasClasses: boolean): StudentColumn[] {
  return [
    ...(rules.ownNumber === "required" ? (["student_number"] as const) : []),
    "first_name",
    "last_name",
    ...(rules.fullDetails ? (["gender", "date_of_birth", "guardian_phone"] as const) : []),
    ...((rules.fullDetails || rules.mixed) && hasClasses ? (["class"] as const) : []),
  ];
}

/** A row as it is checked and kept: names and numbers in capitals, the phone as digits only. */
export const tidyStudentRow = (r: StudentRow, countryId: ID | undefined): StudentRow => ({
  ...capitals(r, ["student_number", "school_system_id", "first_name", "middle_name", "last_name", "gender", "guardian_name"]),
  ...("guardian_phone" in r ? { guardian_phone: importPhone(r.guardian_phone, countryId) } : {}),
});

/** Schools write "N/A" or a dash for a number a student doesn't have. */
const typedNumber = (v: string | undefined) => ((v ?? "").trim().match(/^(n\.?\/?a\.?|none|nil|null|-+|–|—)$/i) ? "" : (v ?? "").trim());

/** The exam number from a row, as the school's country writes it. */
export const jhsOf = (r: Pick<StudentRow, "jhs_index_number" | "admission_year">, rules: Pick<StudentRules, "exam">): string => cleanExamNumber(rules.exam, typedNumber(r.jhs_index_number), r.admission_year);

/** The institution's own student number, or the school system's ID, from a row. */
export const ownNumberOf = (r: StudentRow, column: "student_number" | "school_system_id"): string => typedNumber(r[column]);

/** The index number a row makes, or "" when it doesn't have one. */
export function rowIndex(r: StudentRow, rules: StudentRules): string {
  const jhs = jhsOf(r, rules);
  const year = (r.admission_year ?? "").trim();
  return rules.indexNumber && !examNumberProblem(rules.exam, jhs) && (jhs.length === COMPLETE_DIGITS || !admissionYearProblem(year)) ? indexNumberOf(jhs, year) : "";
}

/** A spreadsheet date as YYYY-MM-DD. Slashed dates are read day first (12/04/2015 is 12 April). Null when it isn't a date. */
export function parseBirthDate(raw: string | undefined): string | null {
  const v = (raw ?? "").trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);
  let [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : dmy ? [dmy[3], dmy[2], dmy[1]] : [];
  if (!y) {
    const t = /\d{4}/.test(v) ? new Date(v) : null;
    if (!t || Number.isNaN(t.getTime())) return null;
    [y, m, d] = [String(t.getFullYear()), String(t.getMonth() + 1), String(t.getDate())];
  }
  const out = `${y}-${m!.padStart(2, "0")}-${d!.padStart(2, "0")}`;
  const check = new Date(`${out}T00:00:00Z`);
  return !Number.isNaN(check.getTime()) && check.toISOString().startsWith(out) ? out : null;
}

const EMAIL = /^\S+@\S+\.\S+$/;
const tally = (values: (string | null)[]) => values.reduce((m, v) => (v ? m.set(v, (m.get(v) ?? 0) + 1) : m), new Map<string, number>());
const rowPupil = (r: StudentRow) => pupilKey({ firstName: r.first_name ?? "", lastName: r.last_name ?? "", dateOfBirth: parseBirthDate(r.date_of_birth) ?? "", guardianPhone: r.guardian_phone ?? "" });

export function checkStudentRows(
  typed: StudentRow[],
  ctx: { rules: StudentRules; /** The rules for a class by name, at a school whose categories differ. */ rulesFor?: (className: string) => StudentRules; schoolId: string; students: Student[]; schools: (Pick<School, "id" | "shortName"> & Partial<Pick<School, "countryId" | "regionId" | "kind">>)[]; /** To find those who already have a Vacation Classes account. */ users?: Pick<User, "id" | "schoolId" | "status" | "email">[]; emails: Set<string>; isClass: (name: string) => boolean; hasClasses: boolean },
): ImportIssue[][] {
  const { schoolId, students, schools } = ctx;
  const country = schools.find((s) => s.id === schoolId)?.countryId ?? DEFAULT_COUNTRY;
  const rows = typed.map((r) => tidyStudentRow(r, country));
  const rulesOf = (r: StudentRow) => ctx.rulesFor?.(r.class ?? "") ?? ctx.rules;
  const mine = students.filter((s) => s.schoolId === schoolId);
  const takenIndexes = takenIndexNumbers(students, schools);
  const myJhs = new Map(mine.flatMap((s) => (s.jhsIndexNumber ? [[s.jhsIndexNumber, `${s.firstName} ${s.lastName}`] as const] : [])));
  const myNumbers = new Set(mine.map((s) => s.studentNumber.toLowerCase()));
  const mySystemIds = new Set(mine.flatMap((s) => (s.schoolSystemId ? [s.schoolSystemId.toLowerCase()] : [])));
  const pupils = knownPupils(students, schools, schoolId);
  const own = (r: StudentRow) => ownNumberOf(r, "student_number").toLowerCase();
  const system = (r: StudentRow) => ownNumberOf(r, "school_system_id").toLowerCase();
  const mail = (r: StudentRow) => (r.email ?? "").trim().toLowerCase();
  const inFile = { index: tally(rows.map((r) => rowIndex(r, rulesOf(r)))), jhs: tally(rows.map((r) => jhsOf(r, ctx.rules))), own: tally(rows.map(own)), system: tally(rows.map(system)), email: tally(rows.map(mail)), pupil: tally(rows.map(rowPupil)) };

  const vacation = findVacationAccounts(
    rows.map((r) => ({ index: rowIndex(r, rulesOf(r)), firstName: r.first_name ?? "", lastName: r.last_name ?? "", dateOfBirth: parseBirthDate(r.date_of_birth) ?? "", guardianPhone: r.guardian_phone ?? "", email: mail(r) })),
    schoolId,
    { students, users: ctx.users ?? [], schools },
  );

  return rows.map((r, i) => {
    const issues: ImportIssue[] = [];
    const account = vacation[i]!;
    const rules = rulesOf(r);
    const jhs = jhsOf(r, rules);
    // Before there are classes, a row at a mixed school needs either an index number or enough to tell pupils apart.
    // So does a senior high row, where the school's own ID does as well.
    const fullDetails = rules.fullDetails || (!jhs && ((!!rules.mixed && !ctx.hasClasses) || (rules.indexNumber && rules.ownNumber === "none" && !system(r))));
    const year = (r.admission_year ?? "").trim();
    const needsYear = rules.indexNumber && !!jhs && jhs.length !== COMPLETE_DIGITS;

    if (!r.first_name || !r.last_name) issues.push({ field: r.first_name ? "last_name" : "first_name", message: "Missing name" });
    issues.push(...badNames(r, { first_name: "first name", middle_name: "middle name", last_name: "last name", guardian_name: "guardian name" }));
    if (year ? admissionYearProblem(year) : needsYear) issues.push({ field: "admission_year", message: !year ? "Missing admission year" : /^\d+$/.test(year) ? "Invalid admission year" : "Admission year must be numbers only" });

    if (rules.ownNumber !== "none") {
      const n = own(r);
      if (!n && rules.ownNumber === "required") issues.push({ field: "student_number", message: "Missing student number" });
      else if (n && myNumbers.has(n)) issues.push({ field: "student_number", message: "Student number already used at this school", kind: "duplicate" });
      else if (n && inFile.own.get(n)! > 1) issues.push({ field: "student_number", message: "Same student number twice in this file", kind: "duplicate" });
    }

    const n = rules.ownId ? system(r) : "";
    if (n && mySystemIds.has(n)) issues.push({ field: "school_system_id", message: "School ID already used at this school", kind: "duplicate" });
    else if (n && inFile.system.get(n)! > 1) issues.push({ field: "school_system_id", message: "Same school ID twice in this file", kind: "duplicate" });

    // Judged by what was typed: "abc" isn't the same as leaving it empty.
    if (rules.jhsIndex !== "none" && typedNumber(r.jhs_index_number)) {
      const idx = rowIndex(r, rules);
      const problem = examNumberProblem(rules.exam, jhs);
      if (problem) issues.push({ field: "jhs_index_number", message: rules.exam.digits ? problem : "Invalid exam number" });
      else {
        if (rules.exam.digits && (r.jhs_index_number ?? "").replace(/\D/g, "").length < 10) issues.push({ field: "jhs_index_number", message: "Leading zeros restored", kind: "warning" });
        if (rules.indexNumber) {
          if (idx && takenIndexes.has(idx)) issues.push({ field: "jhs_index_number", message: `Already registered: ${takenIndexes.get(idx)}`, kind: "duplicate" });
          else if (idx && inFile.index.get(idx)! > 1) issues.push({ field: "jhs_index_number", message: "Same index number twice in this file", kind: "duplicate" });
        } else if (myJhs.has(jhs)) issues.push({ field: "jhs_index_number", message: `Already registered: ${myJhs.get(jhs)}`, kind: "duplicate" });
        else if (inFile.jhs.get(jhs)! > 1) issues.push({ field: "jhs_index_number", message: "Same index number twice in this file", kind: "duplicate" });
      }
    }

    if (fullDetails && !r.gender) issues.push({ field: "gender", message: "Missing gender" });
    else if (r.gender && !/^(m|f|male|female)$/i.test(r.gender)) issues.push({ field: "gender", message: "Invalid gender" });
    if (fullDetails && !r.date_of_birth) issues.push({ field: "date_of_birth", message: "Missing date of birth" });
    else if (r.date_of_birth && !parseBirthDate(r.date_of_birth)) issues.push({ field: "date_of_birth", message: "Invalid date of birth" });
    const phone = r.guardian_phone ? phoneProblem(r.guardian_phone, "Guardian phone", "Invalid guardian phone") : fullDetails ? "Missing guardian phone" : null;
    if (phone) issues.push({ field: "guardian_phone", message: phone });

    if (!ctx.hasClasses) {
      if (r.class) issues.push({ field: "class", message: "Place in a class later", kind: "warning" });
    } else if (r.class ? !ctx.isClass(r.class) : rules.fullDetails || ctx.rules.mixed) issues.push({ field: "class", message: r.class ? "Invalid class" : "Missing class" });

    const email = mail(r);
    if (email && !EMAIL.test(email)) issues.push({ field: "email", message: "Invalid email" });
    else if (email && account.email) issues.push({ field: "email", message: "Email left out: a Vacation Classes account uses it. The student can join the two accounts after signing in", kind: "warning" });
    else if (email && !account.userId && ctx.emails.has(email)) issues.push({ field: "email", message: "A user with this email already exists", kind: "duplicate" });
    else if (email && inFile.email.get(email)! > 1) issues.push({ field: "email", message: "Same email twice in this file", kind: "duplicate" });

    // The index number settles who a student is. Without one, the same name, birthday and guardian phone needs a person to decide.
    if (!rowIndex(r, rules)) {
      const k = rowPupil(r);
      if (k && pupils.has(k)) issues.push({ field: "first_name", message: `Possibly already registered: ${pupils.get(k)}`, kind: "review" });
      else if (k && inFile.pupil.get(k)! > 1) issues.push({ field: "first_name", message: "Same pupil twice in this file?", kind: "review" });
    }
    if (account.userId) issues.push({ field: "first_name", message: "Has a Vacation Classes account: your school will be added to it", kind: "warning" });
    else if (account.maybe && !account.email) issues.push({ field: "first_name", message: "May have a Vacation Classes account: the student can join the two after signing in", kind: "warning" });
    return issues;
  });
}
