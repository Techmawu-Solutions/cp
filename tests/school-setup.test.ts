import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { COUNTRIES, countryById, countryIdOf } from "@/lib/data/geography";
import { createSeed } from "@/lib/data/seed";
import { joinPhone, phoneProblem, redial, splitPhone } from "@/lib/phone";
import { categoryOfLevel, defaultLadder, defaultOutcome, finalsOf, ladderAfterChange, nextLevel, outcomesFor, progressionOf } from "@/lib/promotion";
import { schoolCodeFields, waecNeed } from "@/lib/school-codes";
import { parentAccessDefault, parseCategories } from "@/lib/school-meta";
import { missingProfileFields } from "@/lib/school-profile";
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
  test("Basic, JHS and SHS make one ladder; TVET and SHS finish separately", () => {
    const through = defaultLadder(["Primary", "JHS", "SHS"]);
    assert.equal(through.levels.length, 12);
    assert.deepEqual(through.finals, ["SHS 3"]);
    assert.equal(nextLevel(through.levels, "JHS 3", through.finals), "SHS 1");

    const tech = defaultLadder(["SHS", "TVET"]);
    assert.deepEqual(tech.finals, ["SHS 3", "Year 3"]);
    assert.equal(nextLevel(tech.levels, "SHS 3", tech.finals), null);
    assert.equal(nextLevel(tech.levels, "Year 1", tech.finals), "Year 2");
    assert.equal(defaultOutcome(tech.levels, "SHS 3", tech.finals), "graduate");
    assert.ok(outcomesFor(tech.levels, "SHS 3", tech.finals).includes("graduate"));
    // Basic pupils don't jump to SHS 1.
    assert.deepEqual(defaultLadder(["Primary", "SHS"]).finals, ["Basic 6", "SHS 3"]);
    assert.equal(new Set(defaultLadder(["College", "University"]).levels).size, 4);
  });

  test("adding a category adds its levels, and an edited ladder is kept", () => {
    const basic = { categories: ["Primary" as const], ...defaults(["Primary"]) };
    assert.deepEqual(ladderAfterChange(basic, ["Primary", "JHS"], []), defaultLadder(["Primary", "JHS"]));
    const renamed = { categories: ["Primary" as const], levels: ["P1", "P2"], finalLevels: ["P2"] };
    assert.deepEqual(ladderAfterChange(renamed, ["Primary", "JHS"], []), { levels: ["P1", "P2", "JHS 1", "JHS 2", "JHS 3"], finals: ["JHS 3"] });
    const shs = { categories: ["SHS" as const], levels: ["Form 1", "Form 2"], finalLevels: ["Form 2"] };
    assert.deepEqual(ladderAfterChange(shs, ["SHS", "TVET"], []).finals, ["Form 2", "Year 3"]);
  });

  test("dropping a category keeps the levels its current classes use", () => {
    const both = { categories: ["JHS" as const, "SHS" as const], ...defaults(["JHS", "SHS"]) };
    assert.deepEqual(ladderAfterChange(both, ["JHS"], []), defaultLadder(["JHS"]));
    const kept = ladderAfterChange(both, ["JHS"], ["SHS 3"]);
    assert.deepEqual(kept.levels, ["JHS 1", "JHS 2", "JHS 3", "SHS 3"]);
    assert.deepEqual(kept.finals, ["JHS 3", "SHS 3"]);
  });

  test("the last level is always a final year", () => {
    assert.deepEqual(finalsOf({ categories: ["SHS"], levels: ["SHS 1", "SHS 2"] }), ["SHS 2"]);
    assert.deepEqual(finalsOf({ categories: ["SHS", "TVET"] }), ["SHS 3", "Year 3"]);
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
    assert.equal(studentRules(school, "SHS 2").jhsIndex, "required");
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
    assert.deepEqual(check([row({ class: "SHS 1A" })]), [["Missing admission year", "Missing JHS index number"]]);
    assert.deepEqual(check([row({ class: "JHS 1A" })]), [["Missing gender", "Missing date of birth", "Missing guardian phone"]]);
    assert.deepEqual(check([row(pupil)]), [["Missing class"]]);
    assert.deepEqual(check([row({})], false), [["Missing gender", "Missing date of birth", "Missing guardian phone"]]);
  });
});

function defaults(categories: School["categories"]) {
  const { levels, finals } = defaultLadder(categories);
  return { levels, finalLevels: finals };
}

describe("phone numbers", () => {
  test("the country's dialling code goes in front, without the local 0 where the country drops it", () => {
    assert.equal(joinPhone("gh", "024 555 0101"), "+233 24 555 0101");
    assert.equal(joinPhone("mz", "84 123 4567"), "+258 84 123 4567");
    // Côte d'Ivoire keeps its 0.
    assert.equal(joinPhone("ci", "07 01 23 45 67"), "+225 07 01 23 45 67");
    assert.equal(joinPhone("gh", ""), "");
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
