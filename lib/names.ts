import { z } from "zod";

/**
 * A person's name as forms ask for it: first, middle (optional) and last
 * (cpback Identity\Data\PersonName). The full name, the parts joined, is
 * only for display.
 */
export interface NameParts {
  firstName: string;
  middleName?: string;
  lastName: string;
}

const tidy = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

export function joinName(p: Partial<NameParts>): string {
  return [p.firstName, p.middleName, p.lastName].map(tidy).filter(Boolean).join(" ");
}

/** A name typed whole (older records): the first word, the last word, and anything between as the middle name. */
export function splitName(name: string): NameParts {
  const words = tidy(name).split(" ").filter(Boolean);
  if (words.length < 2) return { firstName: words[0] ?? "", middleName: "", lastName: "" };
  return { firstName: words[0]!, middleName: words.slice(1, -1).join(" "), lastName: words[words.length - 1]! };
}

/** A user's parts: their own, or split from their whole name. */
export const namePartsOf = (u: { name: string } & Partial<NameParts>): NameParts =>
  u.firstName ? { firstName: u.firstName, middleName: u.middleName ?? "", lastName: u.lastName ?? "" } : splitName(u.name);

/** The parts tidied for saving, with the joined name. */
export function nameFields(p: NameParts): Required<NameParts> & { name: string } {
  const out = { firstName: tidy(p.firstName), middleName: tidy(p.middleName), lastName: tidy(p.lastName) };
  return { ...out, name: joinName(out) };
}

/** The parts as the API takes them. */
export const nameBody = (p: NameParts) => ({ first_name: p.firstName.trim(), middle_name: p.middleName?.trim() || null, last_name: p.lastName.trim() });

/** The three fields in a form's schema. */
export const namePartsSchema = {
  firstName: z.string().trim().min(1, "Enter the first name").max(80, "Keep it under 80 characters"),
  middleName: z.string().trim().max(80, "Keep it under 80 characters"),
  lastName: z.string().trim().min(1, "Enter the last name").max(80, "Keep it under 80 characters"),
};
