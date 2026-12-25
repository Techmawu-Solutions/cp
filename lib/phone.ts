import { COUNTRIES, DEFAULT_COUNTRY, countryById } from "@/lib/data/geography";
import type { ID } from "@/lib/types";

/**
 * Phone numbers are kept with their country's dialling code ("+258 84 123 4567").
 * Forms fill the code in from the school's country (spec section 4.1), and people
 * type only the rest.
 */

/** A number from a country that isn't on the platform: kept as typed, with its own code. */
export const OTHER = "other";

/**
 * A number written with its country code but no plus sign ("233 24 555 0110", as lists and templates show it),
 * given its plus back. Only when it starts with a platform country's code and the rest is that country's length,
 * or when it is longer than any local number, so a local number is never mistaken for one. Anything else comes back as it was.
 */
export function withPlus(value: string): string {
  const v = value.trim();
  if (!/^\d[\d\s]*$/.test(v)) return value;
  const digits = v.replace(/\s/g, "");
  const country = COUNTRIES.find((c) => {
    const code = c.dialCode.slice(1);
    const rest = digits.length - code.length;
    return digits.startsWith(code) && rest >= c.phoneDigits[0] && rest <= c.phoneDigits[1];
  });
  return country || /^[1-9]\d{10,14}$/.test(digits) ? `+${v}` : value;
}

/** Splits a number into its country and the part after the dialling code. A number without a code belongs to `fallback`. */
export function splitPhone(value: string, fallback: ID | undefined): { countryId: ID | typeof OTHER; national: string } {
  const v = withPlus(value.trimStart().replace(/^00(?=[1-9])/, "+"));
  if (!v.startsWith("+")) return { countryId: countryById(fallback)?.id ?? DEFAULT_COUNTRY, national: v };
  const country = COUNTRIES.find((c) => v.replace(/\s/g, "").startsWith(c.dialCode));
  if (!country) return { countryId: OTHER, national: v };
  // Skip the code's digits, however they are spaced.
  let i = 1;
  for (let left = country.dialCode.length - 1; left > 0; i++) if (/\d/.test(v[i]!)) left--;
  return { countryId: country.id, national: v.slice(i).trimStart() };
}

/** Puts a number together. The 0 in front of a local number goes where the country drops it (024… → +233 24…). Empty stays empty. */
export function joinPhone(countryId: ID | typeof OTHER, national: string): string {
  const country = countryById(countryId);
  const rest = (country?.trunkZero ? national.trimStart().replace(/^0\s*/, "") : national).trimStart();
  return rest && country ? `${country.dialCode} ${rest}` : rest;
}

/** The same number under another country's code, for when a form's country changes. A number from elsewhere stays as it is. */
export function redial(value: string, from: ID, to: ID): string {
  const { countryId, national } = splitPhone(value, from);
  return countryId === from ? joinPhone(to, national) : value;
}

/** Lists and templates show the country code without a plus sign (e.g. "233 24 555 0101"). */
export function displayPhone(value: string | null | undefined): string {
  return (value ?? "").trim().replace(/^\+/, "");
}

/** What is wrong with a phone number, or null. */
export function phoneProblem(value: string): string | null {
  if (!/^\+?[\d\s]+$/.test(value.trim())) return "Enter a valid phone number";
  const { countryId, national } = splitPhone(value, undefined);
  const digits = national.replace(/\D/g, "").length;
  const country = countryById(countryId);
  if (!country) return digits >= 8 && digits <= 15 ? null : "Enter a valid phone number";
  const [min, max] = country.phoneDigits;
  // A local number may still carry its leading 0 here if it never went through joinPhone.
  const n = country.trunkZero && national.startsWith("0") ? digits - 1 : digits;
  return n >= min && n <= max ? null : `Enter ${min === max ? min : `${min}–${max}`} digits after ${country.dialCode}`;
}
