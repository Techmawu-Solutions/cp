import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createSeed } from "@/lib/data/seed";
import { batchRecord } from "@/lib/vacation-batches";
import { batchTeachers, vacationSchool } from "@/lib/vacation";
import { fromServer, heldMinutes, owedFor, teacherPay, toMinor } from "@/lib/vacation-pay";
import type { LiveSession } from "@/lib/types";

const live = (over: Partial<LiveSession>): LiveSession =>
  ({ id: "l", schoolId: "s", sessionId: "b", courseId: "c", subjectId: "x", classId: "k", teacherId: "t", title: "Algebra", scheduledAt: "2026-12-10T09:00:00.000Z", durationMinutes: 60, status: "ended", waitingRoom: false, ...over }) as LiveSession;

describe("vacation teacher pay (spec section 49.1.5)", () => {
  test("a held class counts from start to end, else its planned length; others count nothing", () => {
    assert.equal(heldMinutes(live({ startedAt: "2026-12-10T09:00:00.000Z", endedAt: "2026-12-10T10:30:00.000Z" })), 90);
    assert.equal(heldMinutes(live({ durationMinutes: 30 })), 30);
    assert.equal(heldMinutes(live({ status: "scheduled" })), 0);
    assert.equal(heldMinutes(live({ status: "cancelled" })), 0);
  });

  test("pay is the hours at the rate, to the nearest minor unit, and nothing without a rate", () => {
    assert.equal(owedFor(120, 50), 100);
    assert.equal(owedFor(50, 45), 37.5);
    assert.equal(owedFor(7, 10), 1.17);
    assert.equal(owedFor(120, null), 0);
  });

  test("the demo batch has a rate, owes for the class held and shows what was paid", () => {
    const db = createSeed();
    const sessionId = db.vacationTeacherPayouts[0]!.sessionId;
    const sheet = teacherPay(db, sessionId);
    assert.equal(sheet.defaultRate, 60);
    const paid = sheet.teachers.find((t) => t.payouts.length > 0)!;
    assert.ok(paid.minutes >= 60);
    assert.equal(paid.owed, owedFor(paid.minutes, 60));
    assert.equal(paid.paid, 30);
    assert.equal(paid.balance, paid.owed - 30);
    assert.equal(sheet.totals.paid, 30);
  });

  test("a teacher's own rate wins over the batch rate", () => {
    const db = createSeed();
    const sessionId = db.vacationTeacherPayouts[0]!.sessionId;
    const teacherId = db.vacationTeacherPayouts[0]!.teacherId;
    db.vacationTeacherRates.push({ id: "vtr_t", schoolId: "x", sessionId, teacherId, hourlyRate: 90 });
    const row = teacherPay(db, sessionId).teachers.find((t) => t.id === teacherId)!;
    assert.equal(row.ownRate, 90);
    assert.equal(row.rate, 90);
    assert.equal(row.owed, owedFor(row.minutes, 90));
  });

  test("the batch record adds pay columns only when asked", () => {
    const db = createSeed();
    const sessionId = db.vacationTeacherPayouts[0]!.sessionId;
    const plain = batchRecord(db, sessionId).sheets.find((s) => s.name === "Teachers")!;
    const paid = batchRecord(db, sessionId, { withPay: true }).sheets.find((s) => s.name === "Teachers")!;
    assert.ok(!plain.header.includes("Amount owed (GHS)"));
    assert.ok(paid.header.includes("Amount owed (GHS)"));
    assert.equal(paid.rows[0]!.length, paid.header.length);
  });

  test("the server's minor units come back as main units", () => {
    const sheet = fromServer({
      session_id: "b",
      currency: "GHS",
      default_rate_minor: 5000,
      totals: { minutes: 120, owed_minor: 10000, paid_minor: 6000, balance_minor: 4000 },
      teachers: [{ id: "t", name: "Mr. Kofi Asante", staff_number: "V1", subjects: [], classes_held: 2, minutes: 120, hours: 2, own_rate_minor: null, rate_minor: 5000, owed_minor: 10000, paid_minor: 6000, balance_minor: 4000, payouts: [{ id: "p", amount_minor: 6000, method: "mobile_money", reference: null, note: null, paid_on: "2026-12-21", recorded_by: "Coordinator" }] }],
    });
    assert.equal(sheet.defaultRate, 50);
    assert.equal(sheet.teachers[0]!.balance, 40);
    assert.equal(sheet.teachers[0]!.payouts[0]!.amount, 60);
    assert.equal(toMinor(12.345), 1235);
  });
});

describe("the public page lists the batch's teachers (spec section 49.1.5)", () => {
  test("only teachers assigned in the batch, with their subjects, and none when switched off", () => {
    const db = createSeed();
    const school = vacationSchool(db)!;
    const session = db.academicSessions.find((s) => s.schoolId === school.id && s.status === "active")!;
    const assigned = new Set(db.teachingAssignments.filter((a) => a.sessionId === session.id).map((a) => a.teacherId));
    const shown = batchTeachers(db, school.id, session);
    assert.ok(shown.length > 0);
    assert.ok(shown.every((t) => assigned.has(t.id) && t.subjects.length > 0));
    assert.equal(shown.length, [...assigned].filter((id) => db.teachers.find((t) => t.id === id)?.status === "active").length);
    assert.deepEqual(batchTeachers(db, school.id, { ...session, batch: { ...session.batch!, showTeachers: false } }), []);
  });
});
