import { hashString } from "@/lib/helpers";
import type { ActivationCode, ID, User } from "@/lib/types";

/**
 * First sign-in for students without an email address, and a new password for
 * those who can't use an emailed link (spec section 10.1). The
 * school prints a sign-in slip, or texts the guardian, with a one-time code;
 * the student uses it to choose a password. Only the code's hash is kept, so a
 * lost slip means issuing a new code, which cancels the old one.
 */

export const ACTIVATION_DAYS = 14;
/** For an account that already has a password: the code is used as soon as it is given. */
export const RESET_HOURS = 24;
export const ACTIVATION_TRIES = 5;

/** No 0/O, 1/I/L or U, which are easily misread on a printed slip. */
const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

export function makeActivationCode(): string {
  let out = "";
  // Values past the last whole multiple of the alphabet are dropped so every letter is equally likely.
  const limit = 256 - (256 % ALPHABET.length);
  while (out.length < 8) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < limit && out.length < 8) out += ALPHABET[b % ALPHABET.length];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

/** As typed by a child: any case, with or without the dash or spaces. */
export const normaliseCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * The code field while it is typed: capitals, with the dash added after the
 * fourth character. `before` is what the field showed, so that deleting back
 * over the dash doesn't bring it straight back.
 */
export function typedCode(value: string, before = ""): string {
  const code = normaliseCode(value).slice(0, 8);
  if (code.length > 4) return `${code.slice(0, 4)}-${code.slice(4)}`;
  return code.length === 4 && value.length > before.length ? `${code}-` : code;
}

/** Stands in for the server's password hash. The prototype has no server to keep a secret from. */
export const hashActivationCode = (userId: ID, code: string) => hashString(`${userId}:${normaliseCode(code)}`).toString(36);

/** The code a user can still use or last had. Issuing a code removes the ones before it. */
export const activationCodeOf = (codes: ActivationCode[], userId: ID) => codes.find((c) => c.userId === userId);

export type ActivationCheck = "ok" | "wrong" | "used" | "expired" | "locked";

export function checkActivationCode(record: ActivationCode | undefined, code: string, now = Date.now()): ActivationCheck {
  if (!record) return "wrong";
  if (record.attempts >= ACTIVATION_TRIES) return "locked";
  // A used or expired code is only reported to someone who typed it correctly.
  if (record.codeHash !== hashActivationCode(record.userId, code)) return "wrong";
  if (record.usedAt) return "used";
  return Date.parse(record.expiresAt) < now ? "expired" : "ok";
}

/** A student with no email who has never set a password: they need a sign-in slip before they can sign in. */
export const needsActivation = (user: Pick<User, "id" | "roleId" | "email" | "status"> | undefined, passwords: Record<string, string>) =>
  !!user && user.roleId === "role_student" && !user.email && user.status === "invited" && !passwords[user.id];

/** `pin`: Basic (Primary) pupils may choose a PIN of six or more digits; everyone else needs a password. */
export function newPasswordProblem(password: string, pin: boolean): string | null {
  if (pin) return password.length >= 6 ? null : "Use at least 6 letters or numbers";
  if (password.length < 8) return "Use at least 8 characters";
  if (!/[0-9]/.test(password)) return "Include at least one number";
  return /[A-Za-z]/.test(password) ? null : "Include at least one letter";
}
