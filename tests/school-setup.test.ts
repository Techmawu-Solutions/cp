import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { COUNTRIES, countryById, countryIdOf } from "@/lib/data/geography";
import { createSeed } from "@/lib/data/seed";
import { displayPhone, joinPhone, phoneProblem, redial, splitPhone, withPlus } from "@/lib/phone";
import { generatedStaffId, nextStaffSeq } from "@/lib/staff-id";
import { categoryOfLevel, defaultLadder, defaultOutcome, finalLevelOf, ladderAfterChange, nextLevel, outcomesFor, progressionOf } from "@/lib/promotion";
import { schoolCodeFields, waecNeed } from "@/lib/school-codes";
import { parentAccessDefault, parseCategories, smsNameProblem } from "@/lib/school-meta";
import { lockedForSchool, missingProfileFields } from "@/lib/school-profile";
import { checkStudentRows, requiredStudentColumns, studentColumns, type StudentRow } from "@/lib/student-import";
import { studentRules } from "@/lib/students";
import type { School } from "@/lib/types";

const none = { waec: new Set<string>(), emis: new Set<string>() };

describe("school codes by country", () => {
  test("WAEC codes exist only in WAEC countries, and are needed where the school sits WAEC exams", () => {
    const need = (id: string, ...c: School["categories"]) => waecNeed(countryById(id)!, c);
    assert.equal(need("gh", "SHS"), "required");
    assert.equal(need("gh", "Primary", "JHS"), "required");
    assert.equal(need("gh", "Primary"), "optional");
    assert.equal(need("ng", "SHS"), "required");
    assert.equal(need("ng", "JHS"), "optional");
    assert.equal(need("mz", "SHS"), "none");
    // In West Africa, but not a WAEC member.
    assert.equal(need("ci", "SHS"), "none");
  });

  test("an optional WAEC code may be empty but not wrong, and every country needs its own code", () => {
    const f = schoolCodeFields("gh", ["Primary"], none);
    assert.ok(f.waecCode.safeParse("").success);
    assert.ok(!f.waecCode.safeParse("123").success);
    for (const c of COUNTRIES) {
      assert.ok(c.schoolCodeLabel, c.name);
      assert.ok(!schoolCodeFields(c.id, ["SHS"], none).emisCode.safeParse("").success, c.name);
    }
  });

  test("seeded schools outside the demo tenants have every code and detail they need", () => {
    const seeded = createSeed().schools.filter((s) => s.id.startsWith("sch_") && /^sch_\d+$/.test(s.id));
    assert.deepEqual(seeded.filter((s) => missingProfileFields(s).length).map((s) => `${countryIdOf(s)} ${s.name}`), []);
    assert.deepEqual(seeded.filter((s) => phoneProblem(s.phone)).map((s) => s.phone), []);
    assert.ok(seeded.some((s) => s.categories.length > 1));
  });
});

describe("a school with several categories", () => {
  test("the categories' levels make one ladder with one final year", () => {
    const through = defaultLadder(["Primary", "JHS", "SHS"]);
    assert.equal(through.levels.length, 12);
    assert.equal(nextLevel(through.levels, "JHS 3"), "SHS 1");
    assert.equal(nextLevel(through.levels, "SHS 3"), null);
    assert.equal(new Set(defaultLadder(["College", "University"]).levels).size, 4);
  });

  test("adding a category adds its levels, and an edited ladder is kept", () => {
    const basic = { categories: ["Primary" as const], ...defaults(["Primary"]) };
    assert.deepEqual(ladderAfterChange(basic, ["Primary", "JHS"], []), defaultLadder(["Primary", "JHS"]));
    const renamed = { categories: ["Primary" as const], levels: ["P1", "P2"] };
    assert.deepEqual(ladderAfterChange(renamed, ["Primary", "JHS"], []), { levels: ["P1", "P2", "JHS 1", "JHS 2", "JHS 3"] });
  });

  test("dropping a category keeps the levels its current classes use", () => {
    const both = { categories: ["JHS" as const, "SHS" as const], ...defaults(["JHS", "SHS"]) };
    assert.deepEqual(ladderAfterChange(both, ["JHS"], []), defaultLadder(["JHS"]));
    const kept = ladderAfterChange(both, ["JHS"], ["SHS 3"]);
    assert.deepEqual(kept.levels, ["JHS 1", "JHS 2", "JHS 3", "SHS 3"]);
  });

  test("a school has one final year: its last level", () => {
    assert.equal(finalLevelOf({ categories: ["SHS"], levels: ["SHS 1", "SHS 2"] }), "SHS 2");
    assert.equal(finalLevelOf({ categories: ["Primary", "JHS"] }), "JHS 3");
    const levels = defaultLadder(["SHS", "TVET"]).levels;
    assert.equal(finalLevelOf({ categories: ["SHS", "TVET"] }), "Year 3");
    assert.equal(nextLevel(levels, "SHS 3"), "Year 1");
    assert.deepEqual(outcomesFor(levels, "SHS 3"), ["promote", "repeat", "leave"]);
    assert.equal(defaultOutcome(levels, "Year 3"), "graduate");
  });

  test("parent access, progression and category names follow every category", () => {
    assert.ok(parentAccessDefault(["JHS", "SHS"]) && !parentAccessDefault(["SHS", "TVET"]));
    assert.equal(progressionOf({ categories: ["College", "University"] }), "credit");
    assert.equal(progressionOf({ categories: ["SHS", "College"] }), "cohort");
    assert.deepEqual(parseCategories("JHS; Basic"), ["Primary", "JHS"]);
    assert.deepEqual(parseCategories("Primary and JHS"), ["Primary", "JHS"]);
    assert.equal(parseCategories("JHS; Cinema"), null);
    assert.equal(parseCategories(""), null);
  });

  test("each student's class decides what they need", () => {
    const school = { id: "x", shortName: "X", categories: ["JHS", "SHS"], countryId: "gh" } as unknown as School;
    assert.equal(categoryOfLevel(school, "SHS 2"), "SHS");
    assert.equal(categoryOfLevel(school, "Form 2"), undefined);
    assert.ok(studentRules(school, "SHS 2").indexNumber);
    assert.equal(studentRules(school, "JHS 1").indexNumber, false);
    const rules = studentRules(school);
    assert.ok(rules.mixed && rules.jhsIndex === "optional" && !rules.indexNumber);
    assert.ok(studentColumns(rules).includes("jhs_index_number"));
    assert.deepEqual(requiredStudentColumns(rules, true), ["first_name", "last_name", "class"]);

    const levels: Record<string, string> = { "JHS 1A": "JHS 1", "SHS 1A": "SHS 1" };
    const row = (r: Partial<StudentRow>) => ({ first_name: "Ama", last_name: "Boateng", ...r }) as StudentRow;
    const check = (rows: StudentRow[], hasClasses = true) =>
      checkStudentRows(rows, { rules, rulesFor: (c) => studentRules(school, levels[c]), schoolId: "x", students: [], schools: [school], emails: new Set(), isClass: (c) => c in levels, hasClasses }).map((i) => i.map((x) => x.message));
    const pupil = { gender: "F", date_of_birth: "2013-04-12", guardian_phone: "024 555 0101" };
    assert.deepEqual(check([row({ ...pupil, class: "JHS 1A" })]), [[]]);
    assert.deepEqual(check([row({ class: "SHS 1A", jhs_index_number: "0012345678", admission_year: "2026" })]), [[]]);
    assert.deepEqual(check([row({ class: "SHS 1A" })]), [["Missing gender", "Missing date of birth", "Missing guardian phone"]]);
    assert.deepEqual(check([row({ class: "JHS 1A" })]), [["Missing gender", "Missing date of birth", "Missing guardian phone"]]);
    assert.deepEqual(check([row(pupil)]), [["Missing class"]]);
    assert.deepEqual(check([row({})], false), [["Missing gender", "Missing date of birth", "Missing guardian phone"]]);
  });
});

function defaults(categories: School["categories"]) {
  return defaultLadder(categories);
}

describe("phone numbers", () => {
  test("the country's dialling code goes in front, without the local 0 where the country drops it", () => {
    assert.equal(joinPhone("gh", "024 555 0101"), "+233 24 555 0101");
    assert.equal(joinPhone("mz", "84 123 4567"), "+258 84 123 4567");
    // Côte d'Ivoire keeps its 0.
    assert.equal(joinPhone("ci", "07 01 23 45 67"), "+225 07 01 23 45 67");
    assert.equal(joinPhone("gh", ""), "");
    assert.equal(displayPhone("+233 24 555 0101"), "233 24 555 0101");
    assert.equal(displayPhone("233 24 555 0101"), "233 24 555 0101");
  });

  test("a number shown with its code but no plus sign is read as international", () => {
    assert.equal(withPlus("233 24 555 0110"), "+233 24 555 0110");
    assert.equal(withPlus("258 84 123 4567"), "+258 84 123 4567");
    assert.equal(withPlus("225 07 01 23 45 67"), "+225 07 01 23 45 67");
    // Local numbers, a Ghana number too short to carry a code, and numbers that already have a plus stay as they are.
    for (const local of ["024 555 0110", "24 555 0110", "233 456 789", "84 123 4567", "+233 24 555 0110", ""]) assert.equal(withPlus(local), local);
    assert.deepEqual(splitPhone("233 24 555 0110", "mz"), { countryId: "gh", national: "24 555 0110" });
    assert.equal(phoneProblem("233 24 555 0110"), null);
  });

  test("a full number shows its own country, however it was typed", () => {
    assert.deepEqual(splitPhone("+258 84 123 4567", "gh"), { countryId: "mz", national: "84 123 4567" });
    assert.deepEqual(splitPhone("00233245550101", "mz"), { countryId: "gh", national: "245550101" });
    assert.deepEqual(splitPhone("+44 20 7946 0000", "gh"), { countryId: "other", national: "+44 20 7946 0000" });
    assert.deepEqual(splitPhone("84 123", "mz"), { countryId: "mz", national: "84 123" });
  });

  test("changing the school's country changes the code but leaves a foreign number alone", () => {
    assert.equal(redial("+233 24 555 0101", "gh", "mz"), "+258 24 555 0101");
    assert.equal(redial("+44 20 7946 0000", "gh", "mz"), "+44 20 7946 0000");
    assert.equal(redial("", "gh", "mz"), "");
  });

  test("the number of digits is checked by country", () => {
    for (const ok of ["+233 30 222 4410", "024 555 0101", "+258 84 123 4567", "+258 21 123 456", "+234 803 123 4567", "+44 20 7946 0000"]) assert.equal(phoneProblem(ok), null, ok);
    for (const bad of ["", "+233 24 555", "+258 84 123 45678", "abc", "+225 07 123"]) assert.ok(phoneProblem(bad), bad);
  });
});

describe("generated staff IDs", () => {
  test("uses hyphens, drops spaces, and continues after older slash IDs", () => {
    assert.equal(generatedStaffId("KATON", 14), "KATON-STF-014");
    assert.equal(generatedStaffId("EVC GH", 1), "EVCGH-STF-001");
    assert.equal(generatedStaffId("Mozano SHS", 1), "MOZANOSHS-STF-001");
    assert.equal(nextStaffSeq(["KATON/STF/002", "KATON-STF-003"], "KATON"), 4);
  });
});

describe("a school's SMS name (spec section 5)", () => {
  test("is optional, and at most 11 letters, digits or spaces", () => {
    for (const fine of ["", "  ", "Mozano SHS", "MozanoSHS26"]) assert.equal(smsNameProblem(fine), null, fine);
    for (const wrong of ["Twelve chars", "Mozano-SHS", "0241234567", "M"]) assert.ok(smsNameProblem(wrong), wrong);
  });

  test("is only the platform administrator's to set, even while empty", () => {
    const school = { id: "x", shortName: "X", categories: ["SHS"], countryId: "gh" } as unknown as School;
    assert.ok(lockedForSchool(school).has("smsName"));
  });
});
