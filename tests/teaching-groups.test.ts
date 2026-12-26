import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { classForSubject, groupName, realClasses, settled } from "@/lib/teaching-groups";
import type { Enrollment, SchoolClass, VacationRegistration } from "@/lib/types";

const at = { schoolId: "s", sessionId: "b" };
const cls = (over: Partial<SchoolClass>): SchoolClass => ({ ...at, id: "shs1", programmeId: "all", name: "SHS 1", level: "SHS 1", capacity: 300, status: "active", ...over });
const group = cls({ id: "g", name: "SHS 1 – Home Economics", groupOf: "shs1", groupFor: [{ subjectId: "eng", programmeIds: ["hec"] }] });
const enrol = (studentId: string, subjectId: string, classId = "shs1"): Enrollment => ({ ...at, id: `${studentId}${subjectId}`, studentId, subjectId, classId, enrolledAt: "2026-12-01T08:00:00.000Z" });
const data = (classes: SchoolClass[], enrollments: Enrollment[]) => ({
  classes,
  enrollments,
  pastEnrollments: [],
  placements: ["ama", "kofi", "esi"].map((studentId) => ({ ...at, id: studentId, studentId, classId: "shs1" })),
  vacationRegistrations: [["ama", "hec"], ["kofi", "sci"], ["esi", undefined]].map(([studentId, programmeId]) => ({ sessionId: "b", studentId, programmeId }) as VacationRegistration),
});

describe("a subject split by programme (spec section 49.1.5)", () => {
  test("only the split programme's students, and only that subject, move to the group", () => {
    const db = data([cls({}), group], [enrol("ama", "eng"), enrol("ama", "maths"), enrol("kofi", "eng"), enrol("esi", "eng")]);
    const next = settled(db, { id: "b", startDate: "2026-12-20" }, ["ama", "kofi", "esi"], "2026-12-10")!;
    assert.deepEqual(next.enrollments.map((e) => e.classId), ["g", "shs1", "shs1", "shs1"]);
    assert.equal(next.pastEnrollments.length, 0);
    assert.equal(settled({ ...db, ...next }, { id: "b", startDate: "2026-12-20" }, ["ama"], "2026-12-10"), null);
  });

  test("in a running batch the earlier registration is kept", () => {
    const next = settled(data([cls({}), group], [enrol("ama", "eng")]), { id: "b", startDate: "2026-12-05" }, ["ama"], "2026-12-10")!;
    assert.deepEqual(next.pastEnrollments.map((p) => [p.classId, p.until]), [["shs1", "2026-12-10"]]);
    assert.equal(next.enrollments[0]!.from, "2026-12-10");
  });

  test("an undone split brings them back", () => {
    const next = settled(data([cls({}), { ...group, groupFor: [] }], [enrol("ama", "eng", "g")]), { id: "b", startDate: "2026-12-20" }, ["ama"], "2026-12-10")!;
    assert.equal(next.enrollments[0]!.classId, "shs1");
  });

  test("groups are named after their programmes and never listed as classes", () => {
    assert.equal(groupName("SHS 1", [{ name: "Home Economics", code: "HEC" }, { name: "Business", code: "BUS" }]), "SHS 1 – Business, Home Economics");
    assert.equal(groupName("SHS 1", ["A", "B", "C"].map((x) => ({ name: `${x} very long programme name`, code: x }))), "SHS 1 – A, B, C");
    assert.deepEqual(realClasses([cls({}), group]).map((c) => c.id), ["shs1"]);
    assert.equal(classForSubject([cls({}), group], "shs1", "maths", "hec"), "shs1");
  });
});
