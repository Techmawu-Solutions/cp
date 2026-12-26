import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { asksExamName, examNameProblem, examNumberOf } from "@/lib/exam-number";
import { studentRules } from "@/lib/students";
import { programmesFor } from "@/lib/vacation";
import { classWithRoom } from "@/lib/vacation-overflow";
import type { Programme, School, SchoolClass } from "@/lib/types";

describe("a school's own name for the exam number (spec section 22.1)", () => {
  test("used outside Ghana, with a usual name when none is given", () => {
    assert.equal(examNumberOf("mz", " Número de exame ").name, "Número de exame");
    assert.equal(examNumberOf("ng").name, "National exam number");
    assert.equal(examNumberOf("ng", "").name, "National exam number");
    assert.equal(examNumberOf("gh", "Something else").name, "JHS index number");
    assert.equal(studentRules({ categories: ["SHS"], countryId: "ng", examNumberName: "BECE number" }).exam.name, "BECE number");
  });

  test("asked only of schools outside Ghana that have such students", () => {
    assert.deepEqual([asksExamName("mz", ["SHS"]), asksExamName("mz", ["Primary"]), asksExamName("gh", ["SHS"])], [true, false, false]);
    assert.deepEqual([examNameProblem(""), examNameProblem("BECE number")], [null, null]);
    assert.ok(examNameProblem("12345"));
  });
});

describe("the programmes of a year group (spec section 49.1.4)", () => {
  const at = { schoolId: "s", sessionId: "b" };
  const prog = (id: string, coversAll = false) => ({ ...at, id, name: id, code: id, description: "", status: "active", coversAll }) as Programme;
  const programmes = [prog("all", true), prog("arts"), prog("business"), prog("science")];
  const schools = [{ id: "s", kind: "vacation", categories: ["JHS", "SHS"] } as unknown as School];
  const cls = (over: Partial<SchoolClass> = {}): SchoolClass => ({ ...at, id: "shs1", programmeId: "all", name: "SHS 1", level: "SHS 1", capacity: 1, status: "active", ...over });

  test("applicants choose from the ticked ones, or from all", () => {
    const ids = (c: SchoolClass) => programmesFor({ programmes, schools }, c).map((p) => p.id);
    assert.deepEqual(ids(cls()), ["arts", "business", "science"]);
    assert.deepEqual(ids(cls({ programmeIds: ["science", "arts"] })), ["arts", "science"]);
    assert.deepEqual(ids(cls({ programmeId: "science" })), []);
  });

  test("a full year group never sends a student to one for other programmes", () => {
    const classes = [cls({ programmeIds: ["arts", "business"] }), cls({ id: "sci", name: "SHS 1 Science", programmeIds: ["science", "business"] })];
    const db = { classes, vacationPrices: [], placements: [{ ...at, id: "p", studentId: "x", classId: "shs1" }] };
    assert.deepEqual(classWithRoom(db, "shs1", [], "business"), { classId: "sci" });
    const made = classWithRoom(db, "shs1", [], "arts");
    assert.ok("add" in made && made.add.name === "SHS 1 – Group 2" && made.add.programmeIds?.length === 2);
  });
});
