import { format, formatDistanceToNow, isToday, isTomorrow, isYesterday } from "date-fns";

/** Short, collision-resistant client-side IDs for records created in the prototype. */
export function uid(prefix = "id"): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

/** Deterministic PRNG (mulberry32) so seeded mock data is identical on every load. */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    pick: <T>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)],
    chance: (p: number) => next() < p,
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const fmtNumber = (n: number) => new Intl.NumberFormat("en-GH").format(Math.round(n));
export const fmtCompact = (n: number) =>
  new Intl.NumberFormat("en-GH", { notation: "compact", maximumFractionDigits: 1 }).format(n);
export const fmtPercent = (n: number, digits = 0) => `${n.toFixed(digits)}%`;

export const fmtDate = (iso: string) => format(new Date(iso), "d MMM yyyy");
export const fmtDateLong = (iso: string) => format(new Date(iso), "d MMMM yyyy");
export const fmtTime = (iso: string) => format(new Date(iso), "h:mm a");
export const fmtDateTime = (iso: string) => format(new Date(iso), "d MMM yyyy, h:mm a");
export const fmtAgo = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true });

export function fmtDay(iso: string): string {
  const d = new Date(iso);
  if (isToday(d)) return "Today";
  if (isTomorrow(d)) return "Tomorrow";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "EEE d MMM");
}

export function fmtDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** A call's length: 2:49, or 1:02:05 past an hour. */
export function fmtClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${h ? `${h}:${pad(m)}` : m}:${pad(Math.floor(seconds % 60))}`;
}

export function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

/** A person's initials: first name and last name, never the middle name or a title ("Mr. Eric Kwame Dzontoh" is ED). */
export function personInitials(name: string): string {
  const words = name
    .replace(/^((Mr|Mrs|Ms|Miss|Dr|Rev|Prof)\.?\s+)+/i, "")
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w));
  const picked = words.length > 1 ? [words[0]!, words.at(-1)!] : words;
  return picked.map((w) => [...w][0]!.toUpperCase()).join("") || name.trim().charAt(0).toUpperCase();
}

/** A school's initials: its first two words. */
export function schoolInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return "Good Morning";
  if (h < 17) return "Good Afternoon";
  return "Good Evening";
}

/** "1 thread", "3 threads". */
export const plural = (n: number, word: string, pluralWord = `${word}s`) => `${n} ${n === 1 ? word : pluralWord}`;

export function sum<T>(items: T[], f: (x: T) => number): number {
  return items.reduce((acc, x) => acc + f(x), 0);
}

export function avg(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

export function groupBy<T, K extends string>(items: T[], key: (x: T) => K): Record<K, T[]> {
  const out = {} as Record<K, T[]>;
  for (const it of items) (out[key(it)] ??= []).push(it);
  return out;
}

export function indexBy<T extends { id: string }>(items: T[]): Map<string, T> {
  return new Map(items.map((x) => [x.id, x]));
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * What someone typed (a name, a message) must not run as a formula when the file is opened in Excel or
 * Sheets, so a cell that starts like one gets a leading apostrophe. Numbers, phone numbers and a lone
 * dash are left as they are.
 */
function safeCell(cell: string | number | null | undefined): string {
  if (cell == null) return "";
  if (typeof cell === "number") return String(cell);
  return /^\s*[=@]|^[\t\r]|^\s*[+-](?![\d\s().,%-]*$)/.test(cell) ? `'${cell}` : cell;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((r) =>
      r
        .map((cell) => {
          const s = safeCell(cell);
          return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\n");
}

export const AVATAR_COLORS = [
  "#2563eb",
  "#16a34a",
  "#db2777",
  "#ea580c",
  "#7c3aed",
  "#0891b2",
  "#ca8a04",
  "#dc2626",
  "#4f46e5",
  "#059669",
];

/** The course's word for a section ("Section", "Module", "Topic"…), singular and plural. */
export function sectionTerm(course: { sectionLabel?: string } | undefined): { one: string; many: string; lower: string } {
  const one = course?.sectionLabel ?? "Section";
  return { one, many: `${one}s`, lower: one.toLowerCase() };
}

/** "Module 2" before a section's title, unless the title already starts with the section word. */
export function sectionPrefix(term: { one: string }, index: number, title: string): string | null {
  return title.trim().toLowerCase().startsWith(term.one.toLowerCase()) ? null : `${term.one} ${index + 1}`;
}

/** The ids in their new order: `id` taken out of `ids` and put before `beforeId`, or last. */
export function placed(ids: string[], id: string, beforeId: string | null): string[] {
  const rest = ids.filter((x) => x !== id);
  const at = beforeId ? rest.indexOf(beforeId) : rest.length;
  rest.splice(at < 0 ? rest.length : at, 0, id);
  return rest;
}
