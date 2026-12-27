import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ASSESSMENT_ITEM_TYPES, CHOOSE_COPY, CREATE_COPY, LOADING_COPY, NONE_LEFT_COPY, OPEN_COPY, REFUSED_COPY, WHICH_COPY, assessmentHref, builderTypeFor, isAssessmentItem, isAssessmentItemType, itemTypeFor } from "@/lib/assessment-items";
import type { AssessmentType } from "@/lib/types";

describe("assignments, quizzes and assessments in a course (spec section 26)", () => {
  test("each assessment type is placed as its own kind, as cpback's ContentItem::typeFor does", () => {
    const placedAs: Record<AssessmentType, string> = { quiz: "quiz", assignment: "assignment", test: "assessment", project: "assessment", examination: "assessment" };
    for (const [type, item] of Object.entries(placedAs)) assert.equal(itemTypeFor(type as AssessmentType), item, type);
    // Creating one from Add content opens the builder on a type that is placed back as the same kind.
    for (const t of ASSESSMENT_ITEM_TYPES) assert.equal(itemTypeFor(builderTypeFor(t)), t);
  });

  test("only an item that names its assessment opens one; lessons never do", () => {
    assert.ok(isAssessmentItem({ type: "quiz", refId: "asm1" }));
    assert.ok(!isAssessmentItem({ type: "quiz", refId: undefined }));
    // A SCORM package's grade item has a refId too, but is a lesson.
    assert.ok(!isAssessmentItem({ type: "scorm", refId: "asm2" }));
    assert.deepEqual(["text", "video", "document", "link", "scorm", "live", "recording"].filter((t) => isAssessmentItemType(t as never)), []);
  });

  test("it opens on the assessment's own page for whoever is looking", () => {
    assert.equal(assessmentHref("student", "a1"), "/student/assessments/a1");
    assert.equal(assessmentHref("teacher", "a1"), "/teacher/assessments/a1");
    assert.equal(assessmentHref("school", "a1"), "/school/assessments/a1");
  });

  test("every kind has every sentence written out, with its own words, and the refusals match cpback's", () => {
    for (const copy of [WHICH_COPY, CREATE_COPY, OPEN_COPY, LOADING_COPY, NONE_LEFT_COPY, CHOOSE_COPY, REFUSED_COPY]) {
      for (const t of ASSESSMENT_ITEM_TYPES) assert.match(copy[t].label, t === "assessment" ? /assessment|test/ : new RegExp(t), `${t}: ${copy[t].label}`);
    }
    // Where a teacher adds one, the shared kind is named by what it holds, and a new one is a test.
    assert.equal(WHICH_COPY.assessment.label, "Which test, project or exam");
    assert.equal(CREATE_COPY.assessment.label, "Create a new test");
    assert.equal(REFUSED_COPY.quiz.label, "Choose one of this course's quizzes.");
    assert.equal(REFUSED_COPY.assignment.label, "Choose one of this course's assignments.");
  });
});
