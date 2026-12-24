import type { ID, VacationReferralCode, VacationRegistration } from "@/lib/types";

/**
 * Referral codes, and how students heard about Vacation Classes (spec section
 * 49.1.4.6; cpback Vacation\Support\ReferralCodes). A code belongs to one
 * country's Vacation Classes and works in every batch.
 */
export const HEARD_FROM = {
  facebook: "Facebook",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  google: "Google search",
  friend: "Friend or family",
  school: "My school or teacher",
  radio_tv: "Radio or TV",
  flyer: "Poster or flyer",
  other: "Other",
} as const;
export type HeardFrom = keyof typeof HEARD_FROM;
export const heardFromLabel = (key: string | null | undefined) => (key && key in HEARD_FROM ? HEARD_FROM[key as HeardFrom] : "");

/** What the registration form keeps. */
export interface ReferralAnswers {
  code: string;
  heardFrom: HeardFrom | "";
  other: string;
}

/** The Referrals page, as the server sends it. */
export interface ReferralReport {
  currency: string;
  registered: number;
  referred: number;
  codes: { id: ID; code: string; owner: string; kind: "student" | "other"; username: string | null; active: boolean; registered: number; paid: number; paid_minor: number; students: { id: ID; name: string; status: string; created_at: string }[] }[];
  heard_from: { key: string; registered: number; paid: number }[];
  not_answered: number;
  other_answers: string[];
}

/** As it is kept: capitals and numbers only, however it was typed. */
export const cleanCode = (typed: string) => typed.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Without 0, O, 1, I and L, which look alike when read out or written down. */
const LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const randomCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => LETTERS[n % LETTERS.length]).join("");

/** The registration page with the code filled in. */
export const referralLink = (origin: string, code: string, country?: string) => `${origin}/vacation/register?ref=${encodeURIComponent(code)}${country ? `&country=${encodeURIComponent(country)}` : ""}`;

/** The Referrals page from the demo's data, counted as cpback VacationReferrals counts it. */
export function referralReport(input: { currency: string; codes: VacationReferralCode[]; registrations: VacationRegistration[]; user: (id: ID) => { name: string; username?: string } | undefined }): ReferralReport {
  const rows = input.registrations.filter((r) => r.status !== "cancelled").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const paid = (list: VacationRegistration[]) => list.filter((r) => r.status === "paid");
  const codes = input.codes
    .map((c) => ({ c, used: rows.filter((r) => r.referralCodeId === c.id) }))
    // Every student has a code, so theirs are listed only once somebody used them (or they were turned off).
    .filter(({ c, used }) => !c.userId || !c.active || used.length > 0)
    .map(({ c, used }) => ({
      id: c.id,
      code: c.code,
      owner: (c.userId ? input.user(c.userId)?.name : c.name) ?? "",
      kind: c.userId ? ("student" as const) : ("other" as const),
      username: (c.userId && input.user(c.userId)?.username) || null,
      active: c.active,
      registered: used.length,
      paid: paid(used).length,
      paid_minor: Math.round(paid(used).reduce((a, r) => a + r.amount, 0) * 100),
      students: used.map((r) => ({ id: r.id, name: input.user(r.userId)?.name ?? "", status: r.status, created_at: r.createdAt })),
    }))
    .sort((a, b) => b.paid - a.paid || b.registered - a.registered || a.owner.localeCompare(b.owner));
  return {
    currency: input.currency,
    registered: rows.length,
    referred: rows.filter((r) => r.referralCodeId).length,
    codes,
    heard_from: Object.keys(HEARD_FROM).map((key) => {
      const said = rows.filter((r) => r.heardFrom === key);
      return { key, registered: said.length, paid: paid(said).length };
    }),
    not_answered: rows.filter((r) => !r.heardFrom).length,
    other_answers: [...new Set(rows.flatMap((r) => r.heardFromOther ?? []))].slice(0, 50),
  };
}
