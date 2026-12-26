import type { SchoolType } from "@/lib/types";

/**
 * The number a student has from the national exam at the end of junior high
 * (spec section 22.1; cpback Academic\Support\ExamNumber). Outside Ghana each
 * school gives its own name for it, at onboarding or in its settings. Only
 * Ghana's name and format are fixed: the JHS (BECE) index number, 10 digits, or 14 in special cases. Always optional, and kept in Student.jhsIndexNumber
 * whatever it is called.
 */
export interface ExamNumber {
  name: string;
  /** How many digits it has (or COMPLETE_DIGITS); undefined where it may be letters and digits of any length. */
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

/** Some of Ghana's index numbers have 14 digits: they are complete, and no year is added. */
export const COMPLETE_DIGITS = 14;

/**
 * As stored. Ghana's: spaces and dashes out, leading zeros Excel dropped put
 * back, and a full 12-digit index number trimmed to the JHS index when it ends
 * with the admission year. Letters stay, so examNumberProblem refuses them.
 * Elsewhere: capitals, single spaces.
 */
export function cleanExamNumber(exam: ExamNumber, typed: string | undefined, admissionYear = ""): string {
  if (!exam.digits) return (typed ?? "").trim().replace(/\s+/g, " ").toUpperCase();
  const number = (typed ?? "").replace(/[\s./\u2010-\u2015-]+/g, "");
  const year = admissionYear.trim();
  if (!/^\d+$/.test(number)) return number;
  if (number.length === exam.digits + 2 && year && number.endsWith(year.slice(-2))) return number.slice(0, exam.digits);
  return number.length >= 7 && number.length < exam.digits ? number.padStart(exam.digits, "0") : number;
}

/** What is wrong with a cleaned number, or null. The same words as the server's. */
export function examNumberProblem(exam: ExamNumber, number: string): string | null {
  if (!exam.digits) return number.length <= MOST && /^(?=.*\d)[A-Z0-9][A-Z0-9 /.-]{2,}$/.test(number) ? null : "Check this number: letters and digits only";
  if (!/^\d+$/.test(number)) return "JHS index number must be numbers only";
  if (number.length === exam.digits || number.length === COMPLETE_DIGITS) return null;
  return number.length === exam.digits + 2 ? "JHS index number doesn't end with the admission year" : "JHS index number must be 10 digits, or 14 in special cases";
}

/** The index number to show: 10 digits and the admission year's last two make 12. One of 14 is complete already. */
export const fullExamNumber = (number: string | undefined, admissionYear: number | string | undefined): string | undefined => (number && admissionYear && /^\d{10}$/.test(number) ? `${number}${String(admissionYear).slice(-2)}` : number);
