import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { contentStart, finishedTitle, nextNumber, restarted, titleStart } from "@/lib/auto-title";

describe("titles that start with the next number", () => {
  test("the number follows how many there are, or the highest one used", () => {
    assert.equal(titleStart("Quiz", []), "Quiz 1 — ");
    assert.equal(nextNumber("Quiz", ["Networking", "QUIZ 2 — Cells"]), 3);
    assert.equal(nextNumber("Quiz", ["Quiz 5 — Cells"]), 6, "earlier ones were deleted");
    assert.equal(nextNumber("Quiz", ["Quizzes 9", "Assignment 7"]), 3);
  });
  test("changing the word keeps what the teacher wrote, and leaves a title of their own", () => {
    assert.equal(restarted("Quiz 1 — ", "Quiz 1 — ", "Assignment 3 — "), "Assignment 3 — ");
    assert.equal(restarted("Quiz 1 — Cells", "Quiz 1 — ", "Assignment 3 — "), "Assignment 3 — Cells");
    assert.equal(restarted("Mid-term", "Quiz 1 — ", "Assignment 3 — "), "Mid-term");
    assert.equal(restarted("", "", "Module 1 — "), "Module 1 — ");
  });
  test("a dash that nothing follows isn't saved", () => {
    assert.equal(finishedTitle("Quiz 2 — "), "Quiz 2");
    assert.equal(finishedTitle("Quiz 2 — Cells "), "Quiz 2 — Cells");
  });
});

describe("titles in Add content", () => {
  test("each type counts its own", () => {
    assert.equal(contentStart("text", []), "Lesson 1 — ");
    assert.equal(contentStart("text", ["Welcome", "Lesson 2 — Cells"]), "Lesson 3 — ");
    assert.equal(contentStart("quiz", ["Quiz 4 — Cells"]), "Quiz 5 — ");
    assert.equal(contentStart("assessment", []), "Test 1 — ");
    assert.equal(contentStart("live", []), "");
  });
});
