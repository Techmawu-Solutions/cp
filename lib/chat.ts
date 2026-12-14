import type { ChatMeeting, ID, MeetingHours, Message, User } from "@/lib/types";

/**
 * Rules behind the Messages page (spec section 41.2), kept free of the store and
 * of React so they can be tested on their own. The workflows that write are in
 * lib/communication.ts.
 */

// ------------------------------------------------------------------ people

export type Presence = "online" | "away" | "offline";

const MINUTE = 60_000;

/** Online within 5 minutes of the last activity, away within the hour, then offline. */
export function presenceOf(user: Pick<User, "id" | "lastActive"> | undefined, now: number, meId?: ID): Presence {
  if (!user) return "offline";
  if (user.id === meId) return "online";
  const age = user.lastActive ? now - Date.parse(user.lastActive) : Infinity;
  return age < 5 * MINUTE ? "online" : age < 60 * MINUTE ? "away" : "offline";
}

export const isStaffRole = (roleId: ID | undefined) => !!roleId && roleId !== "role_student" && roleId !== "role_guardian";

/** Staff see each other's email and phone, and a parent's. Nobody's are shown to students or parents, and a student's aren't shown in chat. */
export const canSeeContact = (viewerRole: ID | undefined, otherRole: ID | undefined) => isStaffRole(viewerRole) && otherRole !== "role_student";

/** Only staff ring someone directly. Students and parents ask for a meeting instead, and join it at its time. */
export const canStartCall = (roleId: ID | undefined) => isStaffRole(roleId);

// ------------------------------------------------------------------ message text

export type Inline = { kind: "text" | "bold" | "italic" | "code"; text: string } | { kind: "link"; text: string; href: string };
export type Block = { kind: "text"; lines: Inline[][] } | { kind: "list"; items: Inline[][] } | { kind: "code"; text: string };

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*)|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)/g;

/** Splits a line into plain, **bold**, *italic*, `code` and links. Only http(s) addresses become links. */
export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of line.matchAll(INLINE)) {
    if (m.index > last) out.push({ kind: "text", text: line.slice(last, m.index) });
    last = m.index + m[0].length;
    if (m[1]) out.push({ kind: "code", text: m[1].slice(1, -1) });
    else if (m[2]) out.push({ kind: "bold", text: m[2].slice(2, -2) });
    else if (m[3]) out.push({ kind: "italic", text: m[3].slice(1, -1) });
    else if (m[4]) out.push({ kind: "link", text: m[4], href: m[5]! });
    else {
      // A full stop or bracket after an address belongs to the sentence.
      const href = m[6]!.replace(/[.,;:!?)\]]+$/, "");
      out.push({ kind: "link", text: href, href });
      last = m.index + href.length;
    }
  }
  if (last < line.length) out.push({ kind: "text", text: line.slice(last) });
  return out;
}

export function parseMessage(body: string): Block[] {
  const blocks: Block[] = [];
  body.split(/```\n?([\s\S]*?)\n?```/g).forEach((part, i) => {
    if (i % 2) return void blocks.push({ kind: "code", text: part });
    if (!part.trim()) return;
    for (const line of part.replace(/^\n+|\n+$/g, "").split("\n")) {
      const item = /^\s*(?:[-•]|\d+\.)\s+(.*)$/.exec(line);
      const prev = blocks.at(-1);
      if (item) {
        if (prev?.kind === "list") prev.items.push(parseInline(item[1]!));
        else blocks.push({ kind: "list", items: [parseInline(item[1]!)] });
      } else if (prev?.kind === "text") prev.lines.push(parseInline(line));
      else blocks.push({ kind: "text", lines: [parseInline(line)] });
    }
  });
  return blocks;
}

/** The message as one plain line, for lists and quotes. */
export const plainText = (body: string) =>
  parseMessage(body)
    .map((b) => (b.kind === "code" ? b.text : (b.kind === "list" ? b.items : b.lines).map((l) => l.map((x) => x.text).join("")).join(" ")))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

export function linksIn(body: string): { text: string; href: string }[] {
  return parseMessage(body).flatMap((b) => (b.kind === "code" ? [] : (b.kind === "list" ? b.items : b.lines).flat().flatMap((x) => (x.kind === "link" ? [{ text: x.text, href: x.href }] : []))));
}

/** How a call reads to this person: they made it or received it, and whether it was answered. */
export const callLabel = (m: Pick<Message, "call" | "senderId">, meId: ID) => (m.call?.status === "missed" ? (m.senderId === meId ? "No answer" : "Missed call") : m.senderId === meId ? "Outgoing call" : "Incoming call");

/** One line for a conversation list. `own` text is what someone wrote, which is never translated. */
export function previewOf(m: Message | undefined, meId: ID): { text: string; own: boolean } {
  if (!m) return { text: "No messages yet", own: false };
  if (m.call) return { text: callLabel(m, meId), own: false };
  if (m.meetingId) return { text: "Meeting request", own: false };
  const text = plainText(m.body);
  if (text) return { text, own: true };
  return { text: m.attachments?.map((a) => a.name).join(", ") ?? "", own: true };
}

export const isImage = (a: { mime: string }) => a.mime.startsWith("image/");

// ------------------------------------------------------------------ Katon AI stand-ins

/** Lines that mention a day, a date or a deadline. English only; Katon AI does this properly in production. */
const DATE_WORDS = /\b(today|tomorrow|tonight|deadline|due|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\s?(?:am|pm)|\d{1,2}:\d{2})\b/i;

export interface CatchUp {
  /** Messages since the reader last wrote, or the last ten when they wrote last. */
  count: number;
  questions: Message[];
  dates: Message[];
  files: number;
  last?: Message;
}

/** What someone returning to a conversation needs to know. */
export function catchUp(messages: Message[], meId: ID): CatchUp {
  const mine = messages.findLastIndex((m) => m.senderId === meId && !m.call);
  const since = messages.slice(mine + 1).filter((m) => m.senderId !== meId);
  const recent = since.length ? since : messages.slice(-10);
  const text = recent.filter((m) => m.body.trim());
  return {
    count: since.length,
    questions: since.filter((m) => m.body.includes("?")),
    dates: text.filter((m) => DATE_WORDS.test(m.body)),
    files: recent.reduce((n, m) => n + (m.attachments?.length ?? 0), 0),
    last: text.at(-1),
  };
}

/** Spacing, capitals and full stops, leaving the words alone. */
export function tidy(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const t = line.replace(/[ \t]+/g, " ").replace(/ ([,.!?;:])/g, "$1").trim();
      if (!t || /^```|^https?:/.test(t)) return t;
      const s = t.replace(/(^|[.!?]\s+|^- )(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\bi\b(?!\.)/g, "I");
      return /[\p{L}\p{N}]$/u.test(s) && !s.startsWith("- ") && !/https?:\/\/\S+$/.test(s) ? `${s}.` : s;
    })
    .join("\n");
}

const FORMAL: [RegExp, string][] = [
  [/^(hi+|hey+|hello+)\b/i, "Good day"],
  [/\bcan't\b/gi, "cannot"],
  [/\bwon't\b/gi, "will not"],
  [/n't\b/g, " not"],
  [/\bI'm\b/gi, "I am"],
  [/\bI'll\b/gi, "I will"],
  [/\bI've\b/gi, "I have"],
  [/\b(thanks|thx|tnx)\b/gi, "thank you"],
  [/\b(pls|plz)\b/gi, "please"],
  [/\bu\b/g, "you"],
  [/\bur\b/g, "your"],
  [/\b(ok|okay|k)\b/gi, "that is fine"],
  [/\basap\b/gi, "as soon as possible"],
];

/** A politer version of a short message. */
export const formal = (text: string) => tidy(FORMAL.reduce((t, [from, to]) => t.replace(from, to), text));

// ------------------------------------------------------------------ meetings

export const MEETING_MINUTES = [15, 20, 30, 45, 60];
/** A meeting can be joined this long before it starts. */
const JOIN_EARLY = 10 * MINUTE;

type Timed = Pick<ChatMeeting, "startsAt" | "minutes">;
const startOf = (m: Timed) => Date.parse(m.startsAt);
const endOf = (m: Timed) => startOf(m) + m.minutes * MINUTE;

export type MeetingPhase = "waiting" | "upcoming" | "now" | "ended" | "unanswered" | "declined" | "cancelled";

export function meetingPhase(m: Pick<ChatMeeting, "status" | "startsAt" | "minutes">, now: number): MeetingPhase {
  if (m.status === "declined" || m.status === "cancelled") return m.status;
  if (m.status === "requested") return now < startOf(m) ? "waiting" : "unanswered";
  return now >= endOf(m) ? "ended" : now >= startOf(m) - JOIN_EARLY ? "now" : "upcoming";
}

/** Another meeting of anyone taking part that overlaps this time. Declined and cancelled ones don't count. */
export function clashingMeeting<T extends Timed & Pick<ChatMeeting, "id" | "status">>(meetings: T[], startsAt: string, minutes: number, exceptId?: ID): T | undefined {
  const t = { startsAt, minutes };
  return meetings.find((m) => m.id !== exceptId && (m.status === "requested" || m.status === "accepted") && startOf(m) < endOf(t) && endOf(m) > startOf(t));
}

/** What is wrong with a proposed time, or null. */
export function meetingTimeProblem(startsAt: string, now: number): string | null {
  const t = Date.parse(startsAt);
  if (Number.isNaN(t)) return "Pick a date and time";
  if (t <= now) return "Pick a time in the future";
  if (t > now + 90 * 24 * 60 * MINUTE) return "Pick a date in the next three months";
  return null;
}

const at = (day: Date, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
};

/** The free times in someone's meeting hours over the next `days` days, grouped by day. */
export function freeSlots(hours: Pick<MeetingHours, "windows" | "minutes">, busy: (Timed & Pick<ChatMeeting, "id" | "status">)[], now: number, days = 14): { day: string; slots: string[] }[] {
  const today = new Date(now);
  const out: { day: string; slots: string[] }[] = [];
  for (let i = 0; i < days; i++) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const slots = new Set<string>();
    for (const w of hours.windows.filter((x) => x.day === day.getDay())) {
      const end = at(day, w.to).getTime();
      for (let t = at(day, w.from).getTime(); t + hours.minutes * MINUTE <= end; t += hours.minutes * MINUTE) {
        const iso = new Date(t).toISOString();
        if (t > now && !clashingMeeting(busy, iso, hours.minutes)) slots.add(iso);
      }
    }
    if (slots.size) out.push({ day: day.toISOString(), slots: [...slots].sort() });
  }
  return out;
}

/** What is wrong with a person's meeting hours, or null. */
export function meetingHoursProblem(windows: MeetingHours["windows"]): string | null {
  if (windows.some((w) => !w.from || !w.to || w.to <= w.from)) return "Each time must end after it starts";
  const overlap = windows.some((a, i) => windows.some((b, j) => j > i && a.day === b.day && a.from < b.to && b.from < a.to));
  return overlap ? "Two times on the same day overlap" : null;
}

// ------------------------------------------------------------------ rows

/** Messages from one person within five minutes share a heading, unless a day, call or meeting comes between. */
export function startsGroup(prev: Message | undefined, m: Message): boolean {
  if (!prev || prev.senderId !== m.senderId || prev.call || prev.meetingId || m.call || m.meetingId || m.replyToId) return true;
  const a = new Date(prev.sentAt);
  const b = new Date(m.sentAt);
  return a.toDateString() !== b.toDateString() || b.getTime() - a.getTime() > 5 * MINUTE;
}
