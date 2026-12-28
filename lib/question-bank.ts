import { uid } from "@/lib/helpers";
import type { Difficulty, ID, Question, QuestionType } from "@/lib/types";

/** The question bank's rules (spec section 37.3), the same as cpback's ManageQuestionBank and QuestionBank. */

export const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

/** What describes a question in the bank, beside the question itself. */
export interface BankDetails {
  topic: string;
  /** Year group, "" for any. */
  level: string;
  difficulty: Difficulty;
  shared: boolean;
}

export interface BankFilter {
  subjectId?: ID;
  topic?: string;
  level?: string;
  difficulty?: Difficulty;
  type?: QuestionType;
  mine?: boolean;
  q?: string;
}

/** How many to pick of each difficulty; `any` takes whatever is left. */
export type PickCounts = Record<Difficulty | "any", number>;

const plain = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** The same for the same question, whatever the spacing, capitals and marks. */
export function fingerprint(q: Question): string {
  return JSON.stringify([q.type, plain(q.prompt), (q.options ?? []).map(plain), plain(q.answer), (q.answers ?? []).map(plain), (q.pairs ?? []).map((p) => [plain(p.left), plain(p.right)]), q.image ?? null, (q.optionImages ?? []).map((x) => x ?? null)]);
}

/** A bank question's copy for an assessment. */
export const copyFromBank = (row: { id: ID; question: Question }): Question => ({ ...row.question, id: uid("q"), bankId: row.id });

/** Picks at random, each question once: the named difficulties first, so "any" can't use up what they need. */
export function pickQuestions<T extends { difficulty: Difficulty; question: Question }>(rows: T[], counts: PickCounts, already: Question[] = [], random: () => number = Math.random): T[] {
  const left = rows.map((row) => ({ row, at: random() })).sort((a, b) => a.at - b.at);
  const taken = new Set(already.map(fingerprint));
  const out: T[] = [];
  for (const level of ["easy", "medium", "hard", "any"] as const) {
    let want = counts[level];
    for (const { row } of left) {
      if (want < 1) break;
      const print = fingerprint(row.question);
      if ((level !== "any" && row.difficulty !== level) || taken.has(print)) continue;
      taken.add(print);
      out.push(row);
      want--;
    }
  }
  return out;
}
