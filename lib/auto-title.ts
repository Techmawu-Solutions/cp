/**
 * Titles that start with the next number (spec sections 25 and 36): "Module 3 — ",
 * "Quiz 2 — ". The teacher writes the rest, or something else altogether.
 */

import type { ContentType } from "@/lib/types";

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The next number for `word`, after how many there are and the highest number already in a title (one may have been deleted). */
export function nextNumber(word: string, titles: readonly string[]): number {
  const numbered = new RegExp(`^\\s*${escaped(word)}\\s+(\\d{1,4})(?!\\d)`, "i");
  return Math.max(titles.length, ...titles.map((t) => Number(numbered.exec(t)?.[1] ?? 0))) + 1;
}

/** How a new title starts. */
export const titleStart = (word: string, titles: readonly string[]): string => `${word} ${nextNumber(word, titles)} — `;

/** What an item's title starts with, by its type; assessments use their own kind. */
const CONTENT_WORD: Partial<Record<ContentType, string>> = { text: "Lesson", video: "Video", document: "Document", link: "Link", scorm: "Activity", quiz: "Quiz", assignment: "Assignment", assessment: "Test" };

/** How a new item's title starts, after the course's titles of that same type ("Lesson 4 — "). */
export function contentStart(type: ContentType, titles: readonly string[]): string {
  const word = CONTENT_WORD[type];
  return word ? titleStart(word, titles) : "";
}

/** The title with its start changed from `was` to `now`, keeping what the teacher wrote. A title of their own stays as it is. */
export const restarted = (title: string, was: string, now: string): string => (title.trim() === "" ? now : was && title.startsWith(was.trimEnd()) ? now + title.slice(was.trimEnd().length).trimStart() : title);

/** The title to save: without a dash that nothing follows ("Quiz 2 — " is "Quiz 2"). */
export const finishedTitle = (title: string): string => title.trim().replace(/\s*—$/, "");

/** For a title field's onFocus: a title that is only its number so far is typed after, never before or over. */
export function typeAfterNumber(e: { currentTarget: HTMLInputElement }): void {
  const el = e.currentTarget;
  if (!/^\S+ \d+ — $/.test(el.value)) return;
  const toEnd = () => el.setSelectionRange(el.value.length, el.value.length);
  toEnd();
  // Again once the browser has done its own selecting (Tab selects everything).
  setTimeout(toEnd);
}
