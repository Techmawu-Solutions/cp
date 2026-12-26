import type { ImportIssue } from "@/components/tables/import-wizard";
import { COUNTRIES, countryById } from "@/lib/data/geography";
import type { ID } from "@/lib/types";

/**
 * How the cells of an uploaded file are written before they are checked and
 * kept (spec section 23.1; cpback App\Support\Imports\ImportText does the same):
 * names and codes in capitals, phone numbers as digits only with the country
 * code. Cleaning a cleaned cell changes nothing.
 */

export const inCapitals = (value: string | undefined): string => (value ?? "").trim().replace(/\s+/g, " ").toUpperCase();

/** The row with these columns in capitals, among those the file has. */
export function capitals<T extends Record<string, string>>(row: T, columns: readonly string[]): T {
  return { ...row, ...Object.fromEntries(columns.filter((c) => c in row).map((c) => [c, inCapitals(row[c])])) };
}

const lengths = COUNTRIES.map((c) => ({ id: c.id, dial: c.dialCode.slice(1), least: c.phoneDigits[0], most: c.phoneDigits[1], dropsZero: c.trunkZero }));

/** "+233 24 555 0110", "024 555 0110" and "245550110" (Excel drops the 0) are all 233245550110 in Ghana. What can't be a number stays as typed. */
export function importPhone(value: string | undefined, countryId: ID | undefined): string {
  const typed = (value ?? "").trim();
  const plain = typed.replace(/[\s().\u2010-\u2015-]+/g, "");
  if (!/^\+?\d+$/.test(plain)) return typed;
  const abroad = /^(\+|00)/.test(plain);
  const digits = plain.replace(/^(\+|00)/, "");
  const national = (rest: string, c: (typeof lengths)[number]) => {
    const n = c.dropsZero ? rest.replace(/^0/, "") : rest;
    return n.length >= c.least && n.length <= c.most ? `${c.dial}${n}` : null;
  };
  for (const c of lengths) {
    const whole = digits.startsWith(c.dial) ? national(digits.slice(c.dial.length), c) : null;
    if (whole) return whole;
  }
  const here = lengths.find((c) => c.id === countryById(countryId)?.id);
  return (!abroad && here && national(digits, here)) || digits;
}

/** Whether a cleaned phone number is one: a platform country's length, or a full number from elsewhere. */
export function phoneFits(cleaned: string): boolean {
  const c = lengths.find((x) => cleaned.startsWith(x.dial));
  if (!c) return /^[1-9]\d{10,14}$/.test(cleaned);
  const rest = cleaned.slice(c.dial.length);
  return /^\d+$/.test(rest) && rest.length >= c.least && rest.length <= c.most;
}

/** What is wrong with a cleaned phone number: letters in it, or not a number anyone has. Null when it is one. */
export const phoneProblem = (cleaned: string, label: string, invalid: string): string | null => (phoneFits(cleaned) ? null : /\p{L}/u.test(cleaned) ? `${label} must be numbers only` : invalid);

/** Whether this can be a person's name: it has letters, and no digits, email or formula ended up in it. */
export const nameFits = (name: string): boolean => /\p{L}/u.test(name) && /^[\p{L}\p{M} '’`.,()&/-]+$/u.test(name);

/** Names that can't be one, among the columns that have something in them. */
export const badNames = (row: Record<string, string | undefined>, columns: Record<string, string>): ImportIssue[] =>
  Object.entries(columns).flatMap(([field, label]) => (row[field] && !nameFits(row[field]) ? [{ field, message: /\d/.test(row[field]) ? `${label.charAt(0).toUpperCase()}${label.slice(1)} must be letters only` : `Invalid ${label}` }] : []));
