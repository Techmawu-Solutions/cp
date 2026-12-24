import type { ID } from "@/lib/types";

/**
 * The Message Center (spec section 41.5): SMS, WhatsApp and email to many people.
 * The words are worked out here as cpback's Communication\Bulk\MessageText does, so
 * the page's counter matches what the server charges for.
 */

export type Channel = "sms" | "whatsapp" | "email";
export type AudienceTo = "students" | "guardians" | "teachers";
export type AudienceBy = "all" | "programmes" | "classes" | "subjects" | "people";
export type PaymentFilter = "any" | "paid" | "unpaid";

export const CHANNELS: Channel[] = ["sms", "whatsapp", "email"];

export interface Draft {
  channels: Channel[];
  to: AudienceTo[];
  by: AudienceBy;
  ids: ID[];
  payment: PaymentFilter;
  subject: string;
  body: string;
}

/** The longest text the server keeps. */
export const SMS_MAX = 480;

const GSM = new Set("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ\u00A7¿abcdefghijklmnopqrstuvwxyzäöñüà");
const GSM_DOUBLE = new Set("^{}\\[~]|€");

/** How many texts the network charges for: 160 characters, or 70 with letters outside its alphabet; less each when joined. */
export function smsParts(text: string): number {
  let places = 0;
  for (const c of text) {
    if (GSM.has(c)) places++;
    else if (GSM_DOUBLE.has(c)) places += 2;
    else return text.length <= 70 ? 1 : Math.ceil(text.length / 67);
  }
  return places <= 160 ? 1 : Math.ceil(places / 153);
}

/** Fills {fields} in. An empty one leaves no double spaces or trailing gaps behind. */
export function fillFields(text: string, vars: Record<string, string>): string {
  return text
    .replace(/\{([^{}\s]{1,40})\}/g, (all, k: string) => vars[k] ?? all)
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The first {field} nobody can fill in, or null. */
export const unknownField = (text: string, fields: string[]) => [...text.matchAll(/\{([^{}\s]{1,40})\}/g)].map((m) => m[1]!).find((f) => !fields.includes(f)) ?? null;

/** Opens WhatsApp on this chat with the words ready; the person still presses Send. */
export const whatsAppUrl = (phone: string, body: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(body)}`;

/** One phone or address, as a plan sends it. */
export interface PlanItem {
  name: string;
  address: string;
  subject: string;
  body: string;
}

export interface PlanPerson {
  /** The person a row stands for: a child's guardian can have more than one. */
  party: string;
  name: string;
  phone: string | null;
  email: string | null;
  vars: Record<string, string>;
}

/** What each channel sends: the same words go to a phone or address once, however many children it belongs to. */
export function plan(people: PlanPerson[], draft: Pick<Draft, "channels" | "subject" | "body">): { people: number; items: Partial<Record<Channel, PlanItem[]>>; missing: Partial<Record<Channel, string[]>> } {
  const items: Partial<Record<Channel, PlanItem[]>> = {};
  const missing: Partial<Record<Channel, string[]>> = {};
  for (const channel of draft.channels) {
    const names = new Map<string, string>();
    const seen = new Set<string>();
    const reached = new Set<string>();
    const list: PlanItem[] = [];
    for (const p of people) {
      if (!names.has(p.party)) names.set(p.party, p.name);
      const address = channel === "email" ? p.email?.trim().toLowerCase() : p.phone?.replace(/[^\d+]/g, "");
      if (!address) continue;
      reached.add(p.party);
      const body = fillFields(draft.body, p.vars);
      const subject = channel === "email" ? fillFields(draft.subject, p.vars) : "";
      const key = [address, subject, body].join("\u0000");
      if (!body || seen.has(key)) continue;
      seen.add(key);
      list.push({ name: p.name, address, subject, body });
    }
    items[channel] = list;
    missing[channel] = [...names].filter(([party]) => !reached.has(party)).map(([, name]) => name);
  }
  return { people: new Set(people.map((p) => p.party)).size, items, missing };
}

// ---- What the page works with, from the server or the demo.

export interface MessageOptions {
  vacation: boolean;
  sms_ready: boolean;
  fields: string[];
  programmes: { id: ID; name: string }[];
  classes: { id: ID; name: string }[];
  subjects: { id: ID; name: string }[];
  templates: MessageTemplate[];
}

export interface MessageTemplate {
  id: ID;
  name: string;
  subject: string | null;
  body: string;
}

export interface MessagePerson {
  id: ID;
  kind: "student" | "teacher";
  name: string;
  detail: string;
}

export interface MessagePreview {
  people: number;
  sms: { recipients: number; parts: number; too_long: number };
  whatsapp: { recipients: number };
  email: { recipients: number };
  missing: Record<Channel, { count: number; names: string[] }>;
  samples: PlanItem[];
}

export interface ChannelCounts {
  total: number;
  waiting: number;
  sent: number;
  delivered: number;
  failed: number;
}

export interface MessageRow {
  id: ID;
  channels: Channel[];
  to: AudienceTo[];
  by: AudienceBy;
  names: string[];
  payment: PaymentFilter;
  subject: string | null;
  body: string;
  status: "scheduled" | "sent" | "cancelled" | "failed";
  failure: string | null;
  scheduled_at: string;
  sent_at: string | null;
  created_at: string;
  author: string | null;
  counts: Record<Channel, ChannelCounts | null>;
}

export interface MessageRecipient {
  id: ID;
  channel: Channel;
  name: string;
  address: string;
  status: "waiting" | "sent" | "delivered" | "failed";
  reason: string | null;
  body: string | null;
  at: string | null;
}

export interface MessageDetail {
  message: MessageRow;
  recipients: MessageRecipient[];
  total: number;
  page: number;
  per_page: number;
}

export interface RecipientFilter {
  channel: Channel | null;
  status: "waiting" | "sent" | "failed" | null;
  page: number;
}

/** What the demo keeps: nothing is really sent. */
export interface DemoBulkMessage {
  id: ID;
  schoolId: ID;
  sessionId: ID;
  row: Omit<MessageRow, "counts">;
  recipients: MessageRecipient[];
}

export interface DemoMessageTemplate extends MessageTemplate {
  schoolId: ID;
}

export function countsOf(recipients: MessageRecipient[]): Record<Channel, ChannelCounts | null> {
  const out: Record<Channel, ChannelCounts | null> = { sms: null, whatsapp: null, email: null };
  for (const r of recipients) {
    const c = (out[r.channel] ??= { total: 0, waiting: 0, sent: 0, delivered: 0, failed: 0 });
    c.total++;
    c[r.status]++;
  }
  return out;
}
