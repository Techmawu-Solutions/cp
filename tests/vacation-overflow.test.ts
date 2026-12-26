import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { classWithRoom, firstClasses, nextClassName, studentClassName } from "@/lib/vacation-overflow";
import type { SchoolClass } from "@/lib/types";

const cls = (over: Partial<SchoolClass>): SchoolClass => ({ id: "c1", schoolId: "s", sessionId: "b", programmeId: "p", name: "SCI 1", level: "SHS 1", capacity: 1, status: "active", ...over });
const data = (classes: SchoolClass[], full: string[]) => ({
  classes,
  placements: full.map((classId, i) => ({ id: `${i}`, schoolId: "s", sessionId: "b", studentId: `st${i}`, classId })),
  vacationPrices: [{ id: "v", sessionId: "b", subjectId: "maths", fee: 0, classIds: ["c1", "c3"] }],
});

describe("a full Vacation Classes class (spec section 49.1.4.2)", () => {
  test("students see their year group, whichever group of it they are in", () => {
    const classes = [cls({ name: "SHS 1" }), cls({ id: "c2", name: "SHS 1 – Group 2", overflowOf: "c1" }), cls({ id: "c3", name: "Evening", overflowOf: "c1" })];
    assert.deepEqual(["c1", "c2", "c3", "none"].map((id) => studentClassName(classes, id)), ["SHS 1", "SHS 1", "Evening", undefined]);
  });

  test("names follow on, and a level's own number is left alone", () => {
    assert.equal(nextClassName("SCI 1", "SHS 1", ["SCI 1", "sci 2"]), "SCI 3");
    assert.equal(nextClassName("SHS 1", "SHS 1", ["SHS 1"]), "SHS 1 – Group 2");
    assert.equal(nextClassName("SHS 1A", "SHS 1", []), "SHS 1A – Group 2");
    assert.equal(nextClassName("x".repeat(60), "SHS 1", []), `${"x".repeat(50)} – Group 2`);
  });

  test("the chosen class while it has a place", () => {
    assert.deepEqual(classWithRoom(data([cls({})], []), "c1", ["maths"]), { classId: "c1" });
  });

  test("then one of the same level and programme that offers the subjects", () => {
    const classes = [cls({}), cls({ id: "c2", name: "SCI 2" }), cls({ id: "c0", name: "X", level: "SHS 2" }), cls({ id: "c3", name: "SCI 3" })];
    assert.deepEqual(classWithRoom(data(classes, ["c1"]), "c1", ["maths"]), { classId: "c3" });
  });

  test("then a new one, which students don't see as a choice", () => {
    const made = classWithRoom(data([cls({ classTeacherId: "t" })], ["c1"]), "c1", ["maths"]);
    assert.ok("add" in made);
    assert.deepEqual([made.add.name, made.add.overflowOf, made.add.classTeacherId, made.add.capacity], ["SCI 2", "c1", undefined, 1]);
    const second = { ...made.add, id: "c2" };
    assert.deepEqual(firstClasses([cls({}), second]).map((c) => c.id), ["c1"]);
    const third = classWithRoom(data([cls({}), second], ["c1", "c2"]), "c1", ["maths"]);
    assert.ok("add" in third && third.add.name === "SCI 3" && third.add.overflowOf === "c1");
  });
});
