/** Flashcards (spec section 30.4): the parts that don't touch the server or the page. */

export type Rating = "again" | "hard" | "good" | "easy";

export const RATINGS: { rating: Rating; label: string }[] = [
  { rating: "again", label: "Again" },
  { rating: "hard", label: "Hard" },
  { rating: "good", label: "Good" },
  { rating: "easy", label: "Easy" },
];

/** The server refuses longer ones too. */
export const MAX_CARDS = 300;

/** When an answer brings the card back. */
export const gapText = (days: number): string => (days <= 0 ? "Again today" : days === 1 ? "Tomorrow" : `In ${days} days`);

/** The cards left in this go after answering the first: one to see again today goes to the end. */
export function afterAnswer<T extends { next_days: Record<Rating, number> }>(queue: T[], reply: { again_today: boolean; next_days: Record<Rating, number> }): T[] {
  const [card, ...rest] = queue;
  if (!card) return queue;
  return reply.again_today ? [...rest, { ...card, next_days: reply.next_days }] : rest;
}

export interface CardRow {
  /** Stays with the row while it's edited. */
  key: string;
  /** The server's id; none for a card not saved yet. Sending it back keeps students' progress. */
  id: string | null;
  front: string;
  back: string;
  hint: string;
}

const isBlank = (r: CardRow) => !r.front.trim() && !r.back.trim() && !r.hint.trim();

/** What to send: rows left empty are dropped. */
export const cardsToSave = (rows: CardRow[]) => rows.filter((r) => !isBlank(r)).map((r) => ({ id: r.id, front: r.front.trim(), back: r.back.trim(), hint: r.hint.trim() || null }));

/** What's missing on a row, or null. */
export function rowProblem(r: CardRow): string | null {
  if (isBlank(r)) return null;
  if (!r.front.trim()) return "Write the question";
  if (!r.back.trim()) return "Write the answer";
  return null;
}

export function moveRow(rows: CardRow[], index: number, by: -1 | 1): CardRow[] {
  const to = index + by;
  if (to < 0 || to >= rows.length) return rows;
  const next = [...rows];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}
