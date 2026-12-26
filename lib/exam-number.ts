import type { SchoolType } from "@/lib/types";

/**
 * The number a student has from the national exam at the end of junior high
 * (spec section 22.1; cpback Academic\Support\ExamNumber). Outside Ghana each
 * school gives its own name for it, at onboarding or in its settings. Only
 * Ghana's name and format are fixed: the 10-digit JHS (BECE) index number. Always optional, and kept in Student.jhsIndexNumber
 * whatever it is called.
 */
export interface ExamNumber {
  name: string;
  /** How many digits it always has; undefined where it may be letters and digits of any length. */
  digits?: number;
  /** The heading for it in import templates. */
  column: "jhs_index_number" | "exam_number";
}

const NAMES: Record<string, string> = { gh: "JHS index number", ci: "Numéro matricule" };
const MOST = 30;

/** The longest name a school can give it. */
export const EXAM_NAME_MAX = 60;

/** `own`: the school's own name for it, used outside Ghana. */
export const examNumberOf = (countryId: string | undefined, own?: string | null): ExamNumber => (countryId === "gh" ? { name: NAMES.gh!, digits: 10, column: "jhs_index_number" } : { name: own?.trim() || NAMES[countryId ?? ""] || "National exam number", column: "exam_number" });

/** Whether a school is asked what it calls the number: outside Ghana, where it has students who took the exam or will. */
export const asksExamName = (countryId: string | undefined, categories: SchoolType[]): boolean => countryId !== "gh" && categories.some((c) => c === "JHS" || c === "SHS" || c === "TVET");

/** What is wrong with a name typed for it, or null. */
export const examNameProblem = (name: string): string | null => (!name.trim() || (/\p{L}/u.test(name) && name.trim().length <= EXAM_NAME_MAX) ? null : `Use words, up to ${EXAM_NAME_MAX} characters`);

/**
 * As stored. Ghana's: digits only, with leading zeros Excel dropped put back,
 * and a full 12-digit index number trimmed to the JHS index when the admission
 * year is known. Elsewhere: capitals, single spaces.
 */
export function cleanExamNumber(exam: ExamNumber, typed: string | undefined, admissionYear = ""): string {
  if (!exam.digits) return (typed ?? "").trim().replace(/\s+/g, " ").toUpperCase();
  const digits = (typed ?? "").replace(/\D/g, "");
  const year = admissionYear.trim();
  if (digits.length === exam.digits + 2 && year && digits.endsWith(year.slice(-2))) return digits.slice(0, exam.digits);
  return digits.length >= 7 && digits.length < exam.digits ? digits.padStart(exam.digits, "0") : digits;
}

/** What is wrong with a cleaned number, or null. */
export function examNumberProblem(exam: ExamNumber, number: string): string | null {
  if (exam.digits) return new RegExp(`^\\d{${exam.digits}}$`).test(number) ? null : "Enter the 10-digit JHS index number";
  return number.length <= MOST && /^(?=.*\d)[A-Z0-9][A-Z0-9 /.-]{2,}$/.test(number) ? null : "Check this number: letters and digits only";
}
