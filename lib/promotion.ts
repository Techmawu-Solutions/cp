import type { ID, ProgressionModel, PromotionOutcome, School, SchoolClass, SchoolType, Student } from "@/lib/types";

/**
 * Promotion, repeating and graduation (spec section 22.4) — the rules, kept free
 * of the store so they can be tested on their own. The workflows that write are
 * in lib/actions.ts.
 */

const range = (prefix: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `${prefix} ${from + i}`);

/** Each category's levels until the school sets its own. The last one is that category's final year. */
export const DEFAULT_LEVELS: Record<SchoolType, string[]> = {
  Primary: range("Basic", 1, 6),
  JHS: range("JHS", 1, 3),
  SHS: range("SHS", 1, 3),
  TVET: range("Year", 1, 3),
  College: ["Level 100", "Level 200", "Level 300", "Level 400"],
  University: ["Level 100", "Level 200", "Level 300", "Level 400"],
};

/** Categories whose students carry on to the next: Basic 6 → JHS 1, JHS 3 → SHS 1. */
const CONTINUES: Partial<Record<SchoolType, SchoolType>> = { Primary: "JHS", JHS: "SHS" };

/**
 * The levels of a school that runs these categories, lowest first, and the ones
 * where students finish. Basic, JHS and SHS continue into each other; the others
 * run side by side, so SHS 3 and Year 3 are both final years at an SHS with TVET.
 */
export function defaultLadder(categories: readonly SchoolType[]): { levels: string[]; finals: string[] } {
  const runs = (c: SchoolType | undefined) => !!c && categories.includes(c);
  const ordered = (Object.keys(DEFAULT_LEVELS) as SchoolType[]).filter(runs);
  return {
    // Colleges and universities share level names, so a school with both lists them once.
    levels: [...new Set(ordered.flatMap((c) => DEFAULT_LEVELS[c]))],
    finals: [...new Set(ordered.filter((c) => !runs(CONTINUES[c])).map((c) => DEFAULT_LEVELS[c].at(-1)!))],
  };
}

/**
 * The ladder after a school's categories change. A ladder nobody has edited is
 * replaced by the new default, keeping any level that current classes use; an
 * edited one is kept, and the added categories' levels go at the end.
 */
export function ladderAfterChange(school: Pick<School, "categories" | "levels" | "finalLevels">, categories: readonly SchoolType[], inUse: readonly string[]): { levels: string[]; finals: string[] } {
  const was = defaultLadder(school.categories);
  const next = defaultLadder(categories);
  const levels = levelsOf(school);
  const finals = finalsOf(school);
  if (levels.join("|") === was.levels.join("|")) {
    const kept = inUse.filter((l) => levels.includes(l) && !next.levels.includes(l));
    // These are all default names, so a kept "SHS 1" goes back to its place after "JHS 3".
    const order = Object.values(DEFAULT_LEVELS).flat();
    const all = [...new Set([...next.levels, ...kept])].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    return kept.length ? { levels: all, finals: [...new Set([...next.finals, ...kept.filter((l) => was.finals.includes(l))])] } : next;
  }
  const added = categories.filter((c) => !school.categories.includes(c));
  if (!added.length) return { levels, finals };
  const more = defaultLadder(added);
  const continues = school.categories.some((c) => added.includes(CONTINUES[c]!));
  return { levels: [...new Set([...levels, ...more.levels])], finals: [...new Set([...finals.filter((l) => !(continues && l === levels.at(-1))), ...more.finals])] };
}

export const levelsOf = (school: Pick<School, "categories" | "levels"> | null | undefined): string[] => (school?.levels?.length ? school.levels : school ? defaultLadder(school.categories).levels : []);

/** Every level whose students graduate. The last level always is one. */
export function finalsOf(school: Pick<School, "categories" | "levels" | "finalLevels"> | null | undefined): string[] {
  if (!school) return [];
  const levels = levelsOf(school);
  const finals = school.finalLevels ?? (school.levels?.length ? [] : defaultLadder(school.categories).finals);
  return levels.filter((l, i) => i === levels.length - 1 || finals.includes(l));
}

/** The category a class level belongs to; undefined when its name doesn't say at a school with several. */
export function categoryOfLevel(school: Pick<School, "categories">, level: string | undefined): SchoolType | undefined {
  if (school.categories.length === 1) return school.categories[0];
  if (!level) return undefined;
  const named = (Object.keys(DEFAULT_LEVELS) as SchoolType[]).filter((c) => school.categories.includes(c) && DEFAULT_LEVELS[c].some((l) => l.toLowerCase() === level.trim().toLowerCase()));
  if (named.length) return named[0];
  const guess = /^(basic|primary|prim|kg|class)\b/i.test(level) ? "Primary" : /^(jhs|junior)/i.test(level) ? "JHS" : /^(shs|senior)/i.test(level) ? "SHS" : undefined;
  return guess && school.categories.includes(guess) ? guess : undefined;
}

/** Universities and colleges progress each student on their own results; schools move classes up together. */
export const progressionOf = (school: Pick<School, "categories" | "progressionModel">): ProgressionModel =>
  school.progressionModel ?? (school.categories.every((c) => c === "University" || c === "College") ? "credit" : "cohort");

export const PROGRESSION_LABEL: Record<ProgressionModel, string> = {
  cohort: "By class (Basic, JHS, SHS)",
  credit: "By student (universities and colleges)",
};

/** The level after this one; null for a final level, undefined for a level that isn't on the ladder. */
export function nextLevel(levels: string[], level: string, finals: string[] = []): string | null | undefined {
  const i = levels.indexOf(level);
  if (i < 0) return undefined;
  return isFinalLevel(levels, level, finals) ? null : levels[i + 1]!;
}

/** `finals` are the final years besides the last level (finalsOf). */
export const isFinalLevel = (levels: string[], level: string, finals: string[] = []) => levels.length > 0 && (levels[levels.length - 1] === level || (finals.includes(level) && levels.includes(level)));

/**
 * The stream that tells a level's classes apart: "SHS 2A" → "A", "JHS 2 Gold" → "Gold".
 * Schools that name classes by number ("2A1" in SHS 2) drop the leading level number instead.
 */
export function streamOf(className: string, level: string): string {
  const name = className.trim();
  if (name.toLowerCase().startsWith(level.toLowerCase())) return name.slice(level.length).trim();
  const n = /(\d+)\s*$/.exec(level)?.[1];
  if (n && name.startsWith(n)) return name.slice(n.length).trim();
  return name;
}

type ClassLike = Pick<SchoolClass, "id" | "name" | "level" | "programmeId">;

/**
 * Suggests the class each source class moves to at the given level: same programme
 * (matched by code, since each session has its own programme records) and same stream.
 * Falls back to the only class of that programme at that level.
 */
export function matchClass(from: ClassLike, level: string, targets: ClassLike[], programmeCode: (programmeId: ID) => string | undefined): ID | undefined {
  const code = programmeCode(from.programmeId);
  const candidates = targets.filter((t) => t.level === level && programmeCode(t.programmeId) === code);
  const stream = streamOf(from.name, from.level).toLowerCase();
  const same = candidates.find((t) => streamOf(t.name, t.level).toLowerCase() === stream);
  if (same) return same.id;
  return candidates.length === 1 ? candidates[0]!.id : undefined;
}

/** Where each source class's students go by default: the next level for promotion, the same level for repeaters. */
export function suggestClassMap(fromClasses: ClassLike[], toClasses: ClassLike[], levels: string[], programmeCode: (programmeId: ID) => string | undefined, finals: string[] = []) {
  const promote: Record<ID, ID | undefined> = {};
  const repeat: Record<ID, ID | undefined> = {};
  for (const c of fromClasses) {
    const next = nextLevel(levels, c.level, finals);
    if (next) promote[c.id] = matchClass(c, next, toClasses, programmeCode);
    repeat[c.id] = matchClass(c, c.level, toClasses, programmeCode);
  }
  return { promote, repeat };
}

/** Final-year students graduate; everyone else moves up. A level off the ladder is left to the administrator. */
export function defaultOutcome(levels: string[], level: string, finals: string[] = []): PromotionOutcome {
  return isFinalLevel(levels, level, finals) ? "graduate" : "promote";
}

/** The outcomes allowed for a student in this level: only final-year students can graduate. */
export function outcomesFor(levels: string[], level: string, finals: string[] = []): PromotionOutcome[] {
  return isFinalLevel(levels, level, finals) ? ["graduate", "repeat", "leave"] : ["promote", "repeat", "leave"];
}

export const OUTCOME_LABEL: Record<PromotionOutcome, string> = { promote: "Promote", repeat: "Repeat", graduate: "Graduate", leave: "Leave the school" };

export const needsClass = (o: PromotionOutcome) => o === "promote" || o === "repeat";

export interface PlannedStudent {
  studentId: ID;
  fromClassId: ID;
  outcome: PromotionOutcome;
  toClassId?: ID;
}

/** Students who'd be left without a class. */
export const unplaced = (rows: PlannedStudent[]) => rows.filter((r) => needsClass(r.outcome) && !r.toClassId);

export function tally(rows: PlannedStudent[]): Record<PromotionOutcome, number> {
  const t: Record<PromotionOutcome, number> = { promote: 0, repeat: 0, graduate: 0, leave: 0 };
  for (const r of rows) t[r.outcome]++;
  return t;
}

/**
 * The subjects a student is registered for in their new class: every core subject,
 * and the electives they took before (matched by catalogue code). A student with
 * no registrations last year takes all the class's subjects.
 */
export function subjectsToEnrol(classSubjects: { subjectId: ID; code: string; core: boolean }[], previousCodes: Set<string>): ID[] {
  if (previousCodes.size === 0) return classSubjects.map((s) => s.subjectId);
  return classSubjects.filter((s) => s.core || previousCodes.has(s.code)).map((s) => s.subjectId);
}

/** YYYY-MM-DD, `days` after `date`. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Choices for how long graduates keep read-only access. */
export const ALUMNI_ACCESS_CHOICES: { days: number | null; label: string }[] = [
  { days: 30, label: "30 days" },
  { days: 90, label: "3 months" },
  { days: 365, label: "1 year" },
  { days: null, label: "No access after graduating" },
];

export const accessUntil = (graduatedOn: string, days: number | null) => (days == null ? undefined : addDays(graduatedOn, days));

export const cohortLabelFor = (graduatedOn: string) => `Class of ${graduatedOn.slice(0, 4)}`;

/** A graduate can still sign in and look back, read-only, until their access ends (inclusive). */
export function alumniAccessOpen(student: Pick<Student, "status" | "alumniAccessUntil">, now = Date.now()): boolean {
  if (student.status !== "graduated") return false;
  if (!student.alumniAccessUntil) return false;
  return new Date(`${student.alumniAccessUntil}T23:59:59`).getTime() >= now;
}

/** Students and parents of a graduate whose access has ended can't open the school any more. */
export const accessEnded = (student: Pick<Student, "status" | "alumniAccessUntil">, now = Date.now()) => student.status === "graduated" && !alumniAccessOpen(student, now);
