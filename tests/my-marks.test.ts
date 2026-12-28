import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { myMarks, type ApiGrades } from "@/lib/api/gradebook";

type Row = ApiGrades[number];
const work = (id: string, total: number, status = "published") => ({ id, title: id, type: "quiz", total_marks: total, due_at: "2026-10-01T10:00:00Z", status }) as Row["assessments"][number];
const score = (assessment: string, value: number | null) => ({ submission_id: `s-${assessment}`, assessment_id: assessment, student_id: "x", score: value, status: value == null ? "submitted" : "graded" }) as Row["scores"][number];
const course = (id: string, part: Partial<Row>) => ({ course: { id }, from: null, until: null, assessments: [], scores: [], ...part }) as unknown as Row;

describe("a student's average mark in each subject (spec section 30)", () => {
  test("counts marked work by its marks, and closed work not handed in as nothing", () => {
    const rows = myMarks(
      [
        course("m", { assessments: [work("a", 10), work("b", 30), work("c", 20), work("d", 10, "closed")], scores: [score("a", 8), score("b", 12), score("c", null)] }),
        course("e", { assessments: [work("f", 10)] }),
      ],
      "school",
      "session",
    );
    // 20 of 50: the work still to be marked is left out.
    assert.deepEqual(rows.map((x) => [x.r.course.id, x.perf.overall]), [["m", 40], ["e", null]]);
  });

  test("leaves out work due before the student joined the class", () => {
    const [row] = myMarks([course("m", { from: "2026-11-01T00:00:00Z", assessments: [work("a", 10)], scores: [score("a", 2)] })], "school", "session");
    assert.equal(row!.perf.overall, null);
    assert.deepEqual(row!.items, []);
  });
});
