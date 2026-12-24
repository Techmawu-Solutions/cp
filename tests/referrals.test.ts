import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanCode, codeProblems, randomCode, referralLink, referralReport } from "@/lib/referrals";
import type { VacationReferralCode, VacationRegistration } from "@/lib/types";

const reg = (id: string, over: Partial<VacationRegistration>): VacationRegistration => ({ id, sessionId: "s", userId: `u_${id}`, studentId: "x", classId: "c", subjectIds: [], amount: 150, status: "paid", source: "new", createdAt: `2026-12-0${id}T00:00:00Z`, ...over });
const code = (id: string, over: Partial<VacationReferralCode>): VacationReferralCode => ({ id, schoolId: "v", code: id.toUpperCase(), active: true, createdAt: "", ...over });

test("a code is the same however it is typed", () => {
  assert.equal(cleanCode(" kasoa-26 "), "KASOA26");
  assert.match(randomCode(), /^[2-9A-HJKMNP-Z]{6}$/);
  assert.equal(referralLink("https://x.example", "K7M2QP", "GH"), "https://x.example/vacation/register?ref=K7M2QP&country=GH");
});

test("an uploaded list says what is wrong, row by row", () => {
  const rows = [{ name: "Tema", code: "tema-26" }, { name: "Radio", code: "" }, { name: "", code: "NONAME" }, { name: "Again", code: "TEMA26" }, { name: "Kasoa", code: "KASOA26" }, { name: "Short", code: "A1" }];
  assert.deepEqual(codeProblems(rows, ["KASOA26"]).map((p) => [p.row, p.field]), [[2, "name"], [3, "code"], [4, "code"], [5, "code"]]);
});

test("the report counts by code and by how students heard, without cancelled ones", () => {
  const report = referralReport({
    currency: "GHS",
    codes: [code("ama", { userId: "u_ama" }), code("kofi", { userId: "u_kofi" }), code("agent", { name: "Agent" }), code("new", { name: "New" }), code("off", { userId: "u_off", active: false })],
    registrations: [
      reg("1", { referralCodeId: "ama", heardFrom: "facebook" }),
      reg("2", { referralCodeId: "ama", heardFrom: "facebook", status: "awaiting_payment" }),
      reg("3", { referralCodeId: "agent", heardFrom: "other", heardFromOther: "Church" }),
      reg("4", { referralCodeId: "ama", status: "cancelled" }),
      reg("5", {}),
    ],
    usedCodes: new Set(["ama", "agent"]),
    user: (id) => ({ name: id }),
  });
  assert.equal(report.registered, 4);
  assert.equal(report.referred, 3);
  // Kofi's code was never used, so it isn't listed; a code turned off still is.
  assert.deepEqual(report.codes.map((c) => [c.id, c.registered, c.paid, c.paid_minor]), [["ama", 2, 1, 15000], ["agent", 1, 1, 15000], ["new", 0, 0, 0], ["off", 0, 0, 0]]);
  // Only one the coordinator made that nobody used can be deleted.
  assert.deepEqual(report.codes.filter((c) => c.deletable).map((c) => c.id), ["new"]);
  assert.deepEqual(report.heard_from.find((h) => h.key === "facebook"), { key: "facebook", registered: 2, paid: 1 });
  assert.equal(report.not_answered, 1);
  assert.deepEqual(report.other_answers, ["Church"]);
});
