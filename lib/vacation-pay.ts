import type { DB } from "@/lib/data/seed";
import { actualMinutes } from "@/lib/live-reports";
import type { ID, LiveSession, TeacherPayMethod } from "@/lib/types";

/**
 * Vacation teacher pay (spec section 49.1.5): hours of live class each teacher
 * held in a batch, their rate, what that comes to, and what has been paid.
 * Amounts are in the currency's main unit (GHS, not pesewas). The API answers
 * in minor units; `fromServer` converts.
 */

export type PayoutView = { id: ID; amount: number; method: TeacherPayMethod; reference: string | null; note: string | null; paidOn: string; recordedBy: string | null };

export type TeacherPayRow = {
  id: ID;
  name: string;
  staffNumber: string;
  subjects: string[];
  classesHeld: number;
  minutes: number;
  hours: number;
  /** The teacher's own rate; null = the batch's rate applies. */
  ownRate: number | null;
  /** The rate that applies; null = no rate set yet. */
  rate: number | null;
  owed: number;
  paid: number;
  balance: number;
  payouts: PayoutView[];
};

export type TeacherPaySheet = {
  defaultRate: number | null;
  totals: { minutes: number; owed: number; paid: number; balance: number };
  teachers: TeacherPayRow[];
};

export const PAY_METHODS: { value: TeacherPayMethod; label: string }[] = [
  { value: "mobile_money", label: "Mobile money" },
  { value: "bank", label: "Bank transfer" },
  { value: "cash", label: "Cash" },
  { value: "other", label: "Other" },
];

/** Minutes a held live class counts for: start to end when both are known, otherwise its planned length. */
export const heldMinutes = (l: LiveSession) => (l.status !== "ended" ? 0 : (actualMinutes(l) ?? l.durationMinutes));

const cents = (n: number) => Math.round(n * 100) / 100;

/** Pay for the minutes at a rate per hour, to the nearest minor unit. */
export const owedFor = (minutes: number, rate: number | null) => (rate == null ? 0 : cents((minutes * rate) / 60));

export function teacherPay(db: DB, sessionId: ID): TeacherPaySheet {
  const session = db.academicSessions.find((s) => s.id === sessionId);
  const defaultRate = session?.batch?.teacherHourlyRate ?? null;
  const assignments = db.teachingAssignments.filter((t) => t.sessionId === sessionId);
  const lives = db.liveSessions.filter((l) => l.sessionId === sessionId && l.status === "ended");
  const rates = db.vacationTeacherRates.filter((r) => r.sessionId === sessionId);
  const payouts = db.vacationTeacherPayouts.filter((p) => p.sessionId === sessionId);
  const ids = new Set<ID>([...assignments.map((a) => a.teacherId), ...lives.map((l) => l.teacherId), ...rates.map((r) => r.teacherId), ...payouts.map((p) => p.teacherId)]);
  const teachers = db.teachers.filter((t) => ids.has(t.id)).sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));

  const rows = teachers.map((t): TeacherPayRow => {
    const held = lives.filter((l) => l.teacherId === t.id);
    const minutes = held.reduce((m, l) => m + heldMinutes(l), 0);
    const ownRate = rates.find((r) => r.teacherId === t.id)?.hourlyRate ?? null;
    const rate = ownRate ?? defaultRate;
    const owed = owedFor(minutes, rate);
    const mine = payouts.filter((p) => p.teacherId === t.id).sort((a, b) => a.paidOn.localeCompare(b.paidOn));
    const paid = cents(mine.reduce((sum, p) => sum + p.amount, 0));
    return {
      id: t.id,
      name: `${t.title} ${t.firstName} ${t.lastName}`,
      staffNumber: t.staffNumber,
      subjects: assignments.filter((a) => a.teacherId === t.id).map((a) => `${db.subjects.find((s) => s.id === a.subjectId)?.name ?? ""} — ${db.classes.find((c) => c.id === a.classId)?.name ?? ""}`),
      classesHeld: held.length,
      minutes,
      hours: +(minutes / 60).toFixed(1),
      ownRate,
      rate,
      owed,
      paid,
      balance: cents(owed - paid),
      payouts: mine.map((p) => ({ id: p.id, amount: p.amount, method: p.method, reference: p.reference ?? null, note: p.note ?? null, paidOn: p.paidOn, recordedBy: p.recordedBy ?? null })),
    };
  });
  return { defaultRate, totals: totalsOf(rows), teachers: rows };
}

export function totalsOf(rows: TeacherPayRow[]): TeacherPaySheet["totals"] {
  return {
    minutes: rows.reduce((t, r) => t + r.minutes, 0),
    owed: cents(rows.reduce((t, r) => t + r.owed, 0)),
    paid: cents(rows.reduce((t, r) => t + r.paid, 0)),
    balance: cents(rows.reduce((t, r) => t + r.balance, 0)),
  };
}

type ServerPayout = { id: string; amount_minor: number; method: string; reference: string | null; note: string | null; paid_on: string; recorded_by: string | null };
export type ServerTeacherPay = {
  session_id: string;
  currency: string;
  default_rate_minor: number | null;
  totals: { minutes: number; owed_minor: number; paid_minor: number; balance_minor: number };
  teachers: {
    id: string;
    name: string;
    staff_number: string;
    subjects: string[];
    classes_held: number;
    minutes: number;
    hours: number;
    own_rate_minor: number | null;
    rate_minor: number | null;
    owed_minor: number;
    paid_minor: number;
    balance_minor: number;
    payouts: ServerPayout[];
  }[];
};

const major = (minor: number) => minor / 100;
const maybe = (minor: number | null) => (minor == null ? null : major(minor));

export function fromServer(page: ServerTeacherPay): TeacherPaySheet {
  return {
    defaultRate: maybe(page.default_rate_minor),
    totals: { minutes: page.totals.minutes, owed: major(page.totals.owed_minor), paid: major(page.totals.paid_minor), balance: major(page.totals.balance_minor) },
    teachers: page.teachers.map((t) => ({
      id: t.id,
      name: t.name,
      staffNumber: t.staff_number,
      subjects: t.subjects,
      classesHeld: t.classes_held,
      minutes: t.minutes,
      hours: t.hours,
      ownRate: maybe(t.own_rate_minor),
      rate: maybe(t.rate_minor),
      owed: major(t.owed_minor),
      paid: major(t.paid_minor),
      balance: major(t.balance_minor),
      payouts: t.payouts.map((p) => ({ id: p.id, amount: major(p.amount_minor), method: p.method as TeacherPayMethod, reference: p.reference, note: p.note, paidOn: p.paid_on, recordedBy: p.recorded_by })),
    })),
  };
}

/** Major units to the API's minor units. */
export const toMinor = (amount: number) => Math.round(amount * 100);
