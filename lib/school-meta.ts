import type { SchoolOwnership, SchoolType } from "@/lib/types";

/** School categories (levels) in display order — spec section 5. */
export const SCHOOL_CATEGORIES = ["Primary", "JHS", "SHS", "TVET", "College", "University"] as const satisfies readonly SchoolType[];

export const CATEGORY_LABEL: Record<SchoolType, string> = {
  Primary: "Basic School (Primary 1–6)",
  JHS: "Junior High School (JHS)",
  SHS: "Senior High School (SHS)",
  TVET: "Technical / Vocational (TVET)",
  College: "College",
  University: "University",
};

/** Compact label for tables and badges. */
export const CATEGORY_SHORT: Record<SchoolType, string> = { Primary: "Basic", JHS: "JHS", SHS: "SHS", TVET: "TVET", College: "College", University: "University" };

/** Categories without repeats, in display order. */
export const sortCategories = (categories: readonly SchoolType[]): SchoolType[] => SCHOOL_CATEGORIES.filter((c) => categories.includes(c));
export const categoriesLabel = (categories: readonly SchoolType[]) => sortCategories(categories).map((c) => CATEGORY_LABEL[c]).join(", ");
/** Whether a school teaches a catalogue subject (spec section 17.1). One that names no kind of school is for them all. */
export const teaches = (school: readonly SchoolType[], subject: { schoolCategories?: readonly SchoolType[] }) => !subject.schoolCategories?.length || subject.schoolCategories.some((c) => school.includes(c));
export const categoriesShort = (categories: readonly SchoolType[]) => sortCategories(categories).map((c) => CATEGORY_SHORT[c]).join(" + ");

/** Longest short name: room for names such as "KETASCO TECH". */
export const SHORT_NAME_MAX = 15;

/** The most letters a phone shows as a text's sender. */
export const SMS_NAME_MAX = 11;
/** What is wrong with a school's SMS name (spec section 5). Empty is fine: its texts then carry the country's sender ID. */
export const smsNameProblem = (raw: string): string | null => {
  const v = raw.trim();
  if (!v) return null;
  if (v.length < 2 || v.length > SMS_NAME_MAX) return `2–${SMS_NAME_MAX} characters`;
  if (!/^[A-Za-z0-9 ]+$/.test(v)) return "Use only letters, numbers and spaces";
  return /[A-Za-z]/.test(v) ? null : "Include at least one letter";
};

export const SCHOOL_OWNERSHIPS = ["public", "private"] as const satisfies readonly SchoolOwnership[];
export const OWNERSHIP_LABEL: Record<SchoolOwnership, string> = { public: "Public", private: "Private" };

/**
 * Whether parent access starts on for a school with these categories (spec section 22.3). Parents of
 * younger pupils usually follow their work; older students are expected to manage their own.
 * The Super Administrator can change it at onboarding and afterwards.
 */
export const parentAccessDefault = (categories: readonly SchoolType[]) => categories.some((c) => c === "Primary" || c === "JHS");

/** The levels a vacation student's current school can be (spec section 49.1.4). */
export const STUDENT_SCHOOL_LEVELS = ["Primary", "JHS", "SHS"] as const satisfies readonly SchoolType[];

/**
 * Reads a category from a spreadsheet cell. Accepts codes and common wordings
 * ("Basic", "Primary School", "Junior High", "senior high school"…).
 */
export function parseCategory(raw: string | undefined): SchoolType | null {
  const v = (raw ?? "").trim().toLowerCase();
  if (!v) return null;
  if (/^(basic|primary|prim|kg)/.test(v) || v.includes("primary") || v.includes("basic")) return "Primary";
  if (v === "jhs" || v.includes("junior")) return "JHS";
  if (v === "shs" || v.includes("senior") || v.includes("secondary")) return "SHS";
  if (v.includes("tvet") || v.includes("technical") || v.includes("vocational")) return "TVET";
  if (v.includes("college")) return "College";
  if (v.includes("university")) return "University";
  return null;
}

/** Reads one or more categories from a spreadsheet cell ("Basic; JHS", "JHS and SHS"). Null if any part isn't recognised. */
export function parseCategories(raw: string | undefined): SchoolType[] | null {
  const parts = (raw ?? "").split(/[;,+&|]|\band\b/i).map((p) => p.trim()).filter(Boolean);
  const found = parts.map(parseCategory);
  return found.length && found.every((c) => c !== null) ? sortCategories(found as SchoolType[]) : null;
}

export function parseOwnership(raw: string | undefined): SchoolOwnership | null {
  const v = (raw ?? "").trim().toLowerCase();
  if (!v) return null;
  if (["public", "government", "govt", "gov"].includes(v)) return "public";
  if (["private", "mission/private"].includes(v) || v.startsWith("priv")) return "private";
  return null;
}

/** Suggested titles for whoever signs a school's report cards and certificates (spec section 5.3); any title can be typed. */
export const HEAD_TITLES = ["Headmaster", "Headmistress", "Head teacher", "Principal", "Director", "Rector"];
/** The same for Vacation Classes, which have no head of school: the signer's name and title are typed (spec section 49.1.1). */
export const VACATION_SIGNER_TITLES = ["Vacation Classes Coordinator", "Head of Vacation Classes", "Programme Director", "Director of Academics", "Country Coordinator"];
