/** Flashcards (spec section 30.4): the parts that don't touch the server or the page. */

import type { ID } from "@/lib/types";

export type Rating = "again" | "hard" | "good" | "easy";

export const RATINGS: { rating: Rating; label: string }[] = [
  { rating: "again", label: "Again" },
  { rating: "hard", label: "Hard" },
  { rating: "good", label: "Good" },
  { rating: "easy", label: "Easy" },
];

/** What a deck's settings may be: the server's DeckSettings has the same. */
export const NEW_PER_DAY = [5, 10, 20, 30, 50] as const;
export const LONGEST_GAP_DAYS = [30, 60, 90, 180, 365] as const;
export const FORGOTTEN_AFTER = [4, 6, 8, 12] as const;

export interface DeckSettings {
  new_per_day: (typeof NEW_PER_DAY)[number];
  longest_gap_days: (typeof LONGEST_GAP_DAYS)[number];
  forgotten_after: (typeof FORGOTTEN_AFTER)[number];
}

export const DECK_SETTINGS: DeckSettings = { new_per_day: 20, longest_gap_days: 365, forgotten_after: 8 };

/** A deck's settings as the form holds them: one that isn't on offer becomes the usual one. */
export const settingsOf = (s: Record<keyof DeckSettings, number> | undefined): DeckSettings => ({
  new_per_day: NEW_PER_DAY.find((n) => n === s?.new_per_day) ?? DECK_SETTINGS.new_per_day,
  longest_gap_days: LONGEST_GAP_DAYS.find((n) => n === s?.longest_gap_days) ?? DECK_SETTINGS.longest_gap_days,
  forgotten_after: FORGOTTEN_AFTER.find((n) => n === s?.forgotten_after) ?? DECK_SETTINGS.forgotten_after,
});

/** The server refuses longer ones too. */
export const MAX_CARDS = 300;

/** When an answer brings the card back. */
export const gapText = (days: number): string => (days <= 0 ? "Again today" : days === 1 ? "Tomorrow" : `In ${days} days`);

/** The cards left in this go after answering the first: one to see again today goes to the end. */
export function afterAnswer<T extends { next_days: Record<Rating, number>; often_forgotten: boolean }>(queue: T[], reply: { again_today: boolean; next_days: Record<Rating, number>; often_forgotten: boolean }): T[] {
  const [card, ...rest] = queue;
  if (!card) return queue;
  return reply.again_today ? [...rest, { ...card, next_days: reply.next_days, often_forgotten: reply.often_forgotten }] : rest;
}

/** A picture on a card: one already in the deck has the server's file id, a new one is a data URL. */
export interface CardPicture {
  /** Empty while the server is still checking the picture. */
  src: string;
  fileId: string | null;
}

export const toPicture = (p: { file_id: string; url: string | null } | null | undefined): CardPicture | null => (p ? { src: p.url ?? "", fileId: p.file_id } : null);

export interface CardRow {
  /** Stays with the row while it's edited. */
  key: string;
  /** The server's id; none for a card not saved yet. Sending it back keeps students' progress. */
  id: string | null;
  front: string;
  back: string;
  hint: string;
  frontPicture: CardPicture | null;
  backPicture: CardPicture | null;
}

const isBlank = (r: CardRow) => !r.front.trim() && !r.back.trim() && !r.hint.trim() && !r.frontPicture && !r.backPicture;

const sent = (p: CardPicture | null) => (p ? (p.fileId ?? p.src) : null);

/** What to send: rows left empty are dropped. */
export const cardsToSave = (rows: CardRow[]) => rows.filter((r) => !isBlank(r)).map((r) => ({ id: r.id, front: r.front.trim(), back: r.back.trim(), hint: r.hint.trim() || null, front_image: sent(r.frontPicture), back_image: sent(r.backPicture) }));

/** What's missing on a row, or null. */
export function rowProblem(r: CardRow): string | null {
  if (isBlank(r)) return null;
  if (!r.front.trim() && !r.frontPicture) return "Write the question, or add a picture";
  if (!r.back.trim() && !r.backPicture) return "Write the answer, or add a picture";
  return null;
}

/** Suggested cards after the ones already written, in place of rows left empty. */
export function addCards(rows: CardRow[], cards: { front: string; back: string; hint: string | null }[], key: () => string): CardRow[] {
  const added = cards.map((c) => ({ key: key(), id: null, front: c.front, back: c.back, hint: c.hint ?? "", frontPicture: null, backPicture: null }));
  return [...rows.filter((r) => !isBlank(r)), ...added].slice(0, MAX_CARDS);
}

export function moveRow(rows: CardRow[], index: number, by: -1 | 1): CardRow[] {
  const to = index + by;
  if (to < 0 || to >= rows.length) return rows;
  const next = [...rows];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}

/** How far a student has got with some cards. */
export interface Mastery {
  cards: number;
  /** Cards that now come back after three weeks or more. */
  known: number;
  /** Seen at least once, and not known well yet. */
  learning: number;
  due: number;
  /** Known well, as a share of all the cards. Never 100 before every card is. */
  percent: number;
}

type Counts = { cards: number; known: number; new: number; due: number };

export function masteryOf(counts: Counts[]): Mastery {
  const sum = (of: (c: Counts) => number) => counts.reduce((n, c) => n + of(c), 0);
  const cards = sum((c) => c.cards);
  const known = sum((c) => c.known);
  return { cards, known, learning: Math.max(0, cards - sum((c) => c.new) - known), due: sum((c) => c.due), percent: cards ? Math.floor((known / cards) * 100) : 0 };
}

/** A student's mastery in each subject that has cards, by name. */
export function masteryBySubject<T extends { course: { id: ID; subject: string; color: string }; counts: Counts }>(decks: T[]): (Mastery & T["course"])[] {
  const courses = new Map<ID, T[]>();
  decks.filter((d) => d.counts.cards > 0).forEach((d) => courses.set(d.course.id, [...(courses.get(d.course.id) ?? []), d]));
  return [...courses.values()].map((group) => ({ ...group[0]!.course, ...masteryOf(group.map((d) => d.counts)) })).sort((a, b) => a.subject.localeCompare(b.subject));
}
