import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { charged, chargedMajor, compulsoryIds, passwordChecks, selection, shortText, type FeeRule, subjectGroups } from "@/lib/vacation-rules";

const prices: FeeRule[] = [
  { subjectId: "maths", fee: 150, classIds: [] },
  { subjectId: "english", fee: 120, compulsory: true, classIds: ["shs1"] },
  { subjectId: "physics", fee: 100, classIds: [] },
  { subjectId: "ict", fee: 80, compulsory: true, classIds: ["jhs3"] },
];

describe("vacation registration rules (spec section 49.1.3, same as cpback VacationQuote)", () => {
  test("compulsory subjects belong to the classes they are offered to", () => {
    assert.deepEqual(compulsoryIds(prices, "shs1"), ["english"]);
    assert.deepEqual(compulsoryIds(prices, "jhs3"), ["ict"]);
  });

  test("a markup is added to the nearest unit, the same as the server", () => {
    assert.equal(charged(15000, 2.5), 15375);
    assert.equal(charged(12345, 2.5), 12654);
    assert.equal(charged(15000, 0), 15000);
    assert.equal(charged(0, 10), 0);
    assert.equal(chargedMajor(123.45, 2.5), 126.54);
  });

  test("picked subjects get the compulsory ones added at their fee", () => {
    const s = selection({ prices, classId: "shs1", picked: ["maths"] });
    assert.deepEqual(s.subjectIds, ["maths", "english"]);
    assert.equal(s.total, 270);
    assert.equal(s.bundleTotal, null);
  });

  test("a bundle costs the sum of its fees, plus compulsory subjects it lacks", () => {
    const s = selection({ prices, classId: "shs1", bundleSubjectIds: ["maths", "physics"] });
    assert.equal(s.bundleTotal, 250);
    assert.deepEqual(s.extraIds, ["english"]);
    assert.equal(s.total, 370);
    const has = selection({ prices, classId: "shs1", bundleSubjectIds: ["maths", "english"] });
    assert.deepEqual(has.extraIds, []);
    assert.equal(has.total, 270);
  });

  test("subjects picked beside a bundle are added at their own fee, once", () => {
    const s = selection({ prices, classId: "shs1", bundleSubjectIds: ["maths", "english"], picked: ["physics", "maths"] });
    assert.deepEqual(s.subjectIds, ["maths", "english", "physics"]);
    assert.deepEqual(s.extraIds, ["physics"]);
    assert.equal(s.bundleTotal, 270);
    assert.equal(s.total, 370);
  });

  test("the minimum counts compulsory subjects", () => {
    assert.equal(selection({ prices, classId: "shs1", picked: ["maths"], minSubjects: 3 }).short, 1);
    assert.equal(selection({ prices, classId: "shs1", picked: ["maths", "physics"], minSubjects: 3 }).short, 0);
    assert.equal(shortText(3, 1), "Choose 1 more subject: at least 3 are needed, compulsory ones included.");
  });

  test("passwords need 8 characters, a letter and a number, and not the student's name or email", () => {
    const who = { email: "ama.mensah@example.com", firstName: "Ama", lastName: "Mensah" };
    assert.equal(passwordChecks("short1", who).ok, false);
    assert.equal(passwordChecks("onlyletters", who).ok, false);
    assert.equal(passwordChecks("mensah2026", who).checks.find((c) => c.key === "personal")?.ok, false);
    const good = passwordChecks("Kente-River-58", who);
    assert.equal(good.ok, true);
    assert.equal(good.strength, 4);
    assert.equal(passwordChecks("", who).strength, 0);
  });
});

test("the programme's own subjects and core ones come first (spec section 49.1.4)", () => {
  const subjects = [{ id: "phy", programmeId: "sci" }, { id: "eng", programmeId: null }, { id: "food", programmeId: "hec" }, { id: "maths" }];
  const { first, others } = subjectGroups(subjects, "hec");
  assert.deepEqual([first.map((s) => s.id), others.map((s) => s.id)], [["eng", "food", "maths"], ["phy"]]);
  assert.equal(subjectGroups(subjects, "").first.length, 4);
});
