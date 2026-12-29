/**
 * Vacation Classes registration rules (spec section 49.1.3), the same in demo
 * mode and on the server (cpback VacationQuote):
 * - a compulsory subject is in every registration for the classes it is offered to;
 * - a bundle costs the sum of its subjects' fees; subjects picked beside it, and
 *   compulsory subjects it doesn't have, are added at their own fee;
 * - a registration needs at least the batch's minimum number of subjects,
 *   compulsory ones included, before it can be paid for.
 * - the batch's markup is added to each fee first (`charged`, cpback VacationMarkup).
 * A batch can price by the number of subjects instead (`pricedByNumber`, cpback
 * BundlePrice): the smallest bundle that holds the paid subjects, then the extra
 * price for each one past the biggest; dearer subjects add their extra charge.
 * Fees are in whatever unit the caller uses (GHS in demo mode, minor units from the API).
 */

export interface FeeRule {
  subjectId: string;
  fee: number;
  compulsory?: boolean;
  /** Takes no place in a bundle. Only looked at when the batch prices by the number of subjects, like the next. */
  free?: boolean;
  /** What a dearer subject adds to the price of a bundle. */
  surcharge?: number;
  /** Classes it is offered to; empty = every class. */
  classIds: string[];
}

export function offeredTo(rule: FeeRule, classId: string) {
  return rule.classIds.length === 0 || rule.classIds.includes(classId);
}

/** The highest markup a batch can have, in percent. */
export const MAX_MARKUP = 100;

/** A fee in minor units with the batch's markup, to the nearest unit; the same sum as cpback's VacationMarkup. */
export function charged(feeMinor: number, percent: number) {
  return Math.floor((feeMinor * (10000 + Math.round(percent * 100)) + 5000) / 10000);
}

/** The same for a fee in whole currency, as demo mode keeps them. */
export const chargedMajor = (fee: number, percent: number) => charged(Math.round(fee * 100), percent) / 100;

/** The compulsory subjects for a class. */
export function compulsoryIds(prices: FeeRule[], classId: string): string[] {
  return prices.filter((p) => p.compulsory && offeredTo(p, classId)).map((p) => p.subjectId);
}

/** What subjects cost together: a bundle's price. */
export function feesOf(prices: FeeRule[], subjectIds: string[]) {
  return subjectIds.reduce((sum, id) => sum + (prices.find((p) => p.subjectId === id)?.fee ?? 0), 0);
}

/** What a number of subjects costs, for one year group or (classId null) for all without their own. */
export interface BundlePlan {
  classId: string | null;
  /** Each subject past the biggest bundle, and each added after paying once the bundle is full. */
  extra: number;
  sizes: { subjects: number; price: number }[];
}

export const planFor = (plans: BundlePlan[], classId: string) => plans.find((p) => p.classId === classId) ?? plans.find((p) => p.classId === null);

export interface Priced {
  /** Paid subjects, the free ones left out. */
  count: number;
  /** The bundle they are in; null when everything is free. */
  size: number | null;
  bundlePrice: number;
  /** Subjects past the biggest bundle. */
  extraCount: number;
  extraEach: number;
  /** Subjects with an extra charge. */
  dearer: { subjectId: string; amount: number }[];
  total: number;
}

export function pricedByNumber(plan: BundlePlan, prices: FeeRule[], subjectIds: string[]): Priced {
  const paid = prices.filter((p) => subjectIds.includes(p.subjectId) && !p.free);
  const sizes = [...plan.sizes].sort((a, b) => a.subjects - b.subjects);
  const count = paid.length;
  const size = count === 0 ? undefined : (sizes.find((x) => x.subjects >= count) ?? sizes.at(-1));
  const extraCount = size ? Math.max(0, count - size.subjects) : 0;
  const dearer = paid.flatMap((p) => (p.surcharge ? [{ subjectId: p.subjectId, amount: p.surcharge }] : []));
  const total = (size?.price ?? 0) + extraCount * plan.extra + dearer.reduce((sum, d) => sum + d.amount, 0);
  return { count, size: size?.subjects ?? null, bundlePrice: size?.price ?? 0, extraCount, extraEach: plan.extra, dearer, total };
}

/** What subjects added to a paid registration cost: places left in its bundle are filled first (cpback BundlePrice::added). */
export function addedTotal(bundle: { placesLeft: number; extra: number }, added: { free?: boolean; surcharge?: number }[]) {
  const paid = added.filter((s) => !s.free);
  return Math.max(0, paid.length - bundle.placesLeft) * bundle.extra + paid.reduce((sum, s) => sum + (s.surcharge ?? 0), 0);
}

/** One subject is no bundle. The same words as cpback's receipts. */
export const bundleName = (size: number | null | undefined) => (size && size > 1 ? `Bundle of ${size} subjects` : undefined);

export interface Selection {
  /** Everything the registration includes: the bundle or the picked subjects, plus compulsory ones. */
  subjectIds: string[];
  /** Compulsory subjects for the class (always included). */
  compulsoryIds: string[];
  /** Subjects on top of a bundle: picked beside it, or compulsory and not in it. */
  extraIds: string[];
  /** The bundle's own price, when a bundle is chosen. */
  bundleTotal: number | null;
  total: number;
  /** How the total is made up, when the batch prices by the number of subjects. */
  priced: Priced | null;
  /** How many more subjects are needed to reach the minimum (0 = enough). */
  short: number;
}

export function selection(input: { prices: FeeRule[]; classId: string; bundleSubjectIds?: string[] | null; picked?: string[]; minSubjects?: number; skip?: Set<string>; plan?: BundlePlan | null }): Selection {
  const skip = input.skip ?? new Set<string>();
  const compulsory = input.classId ? compulsoryIds(input.prices, input.classId).filter((id) => !skip.has(id)) : [];
  const picked = (input.picked ?? []).filter((id) => !skip.has(id));
  const base = input.bundleSubjectIds ? input.bundleSubjectIds.filter((id) => !skip.has(id)) : picked;
  const extraIds = [...new Set([...(input.bundleSubjectIds ? picked : []), ...compulsory])].filter((id) => !base.includes(id));
  const subjectIds = [...base, ...extraIds];
  const bundleTotal = input.bundleSubjectIds ? feesOf(input.prices, input.bundleSubjectIds) : null;
  const priced = input.plan ? pricedByNumber(input.plan, input.prices, subjectIds) : null;
  const total = priced ? priced.total : bundleTotal !== null ? bundleTotal + feesOf(input.prices, extraIds) : feesOf(input.prices, subjectIds);
  const min = Math.max(1, input.minSubjects ?? 1);
  return { subjectIds, compulsoryIds: compulsory, extraIds, bundleTotal, total, priced, short: Math.max(0, min - subjectIds.length) };
}

/** The sentence for a selection that is short of the minimum. */
export function shortText(minSubjects: number, short: number) {
  return short === 1 ? `Choose 1 more subject: at least ${minSubjects} are needed, compulsory ones included.` : `Choose ${short} more subjects: at least ${minSubjects} are needed, compulsory ones included.`;
}

export interface PasswordCheck {
  key: "length" | "letter" | "number" | "personal";
  label: string;
  ok: boolean;
}

/**
 * The password rules cpback enforces (StartRegistrationRequest and
 * StartRegistration::checkPassword): 8 characters with a letter and a number,
 * not the student's name or email. Strength 0–4 is for the meter only.
 */
export function passwordChecks(password: string, person: { email?: string; firstName?: string; lastName?: string }): { checks: PasswordCheck[]; ok: boolean; strength: 0 | 1 | 2 | 3 | 4 } {
  const pw = password.toLowerCase();
  const parts = [(person.email ?? "").split("@")[0], person.firstName ?? "", person.lastName ?? ""].map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 3);
  const checks: PasswordCheck[] = [
    { key: "length", label: "At least 8 characters", ok: password.length >= 8 },
    { key: "letter", label: "A letter", ok: /\p{L}/u.test(password) },
    { key: "number", label: "A number", ok: /\d/.test(password) },
    { key: "personal", label: "Not your name or email", ok: password.length > 0 && !parts.some((p) => pw.includes(p)) },
  ];
  const ok = checks.every((c) => c.ok);
  let strength = 0;
  if (password.length > 0) {
    strength = 1;
    if (ok) {
      strength = 2;
      const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
      if (password.length >= 10 && kinds >= 3) strength = 3;
      if (password.length >= 12 && kinds >= 3) strength = 4;
    }
  }
  return { checks, ok, strength: strength as 0 | 1 | 2 | 3 | 4 };
}

export const STRENGTH_LABEL = ["", "Too weak", "Fair", "Good", "Strong"] as const;

/**
 * Core subjects (no programme) and the student's own programme's come first; the
 * others can be taken too. Without a programme, every subject is in one list.
 */
export function subjectGroups<T extends { programmeId?: string | null }>(subjects: T[], programmeId: string): { first: T[]; others: T[] } {
  if (!programmeId) return { first: subjects, others: [] };
  const own = (s: T) => !s.programmeId || s.programmeId === programmeId;
  return { first: subjects.filter(own), others: subjects.filter((s) => !own(s)) };
}
