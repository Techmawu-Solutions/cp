import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { badgeFor, earnedBadges } from "@/lib/badges";
import type { Assessment, AssessmentType, Submission } from "@/lib/types";

const work = (id: string, over: Partial<Assessment> = {}) => ({ id, title: id, type: "quiz", totalMarks: 20, status: "published", subjectId: "ict", ...over }) as Assessment;
const mark = (assessmentId: string, score: number | null, day = "01", studentId = "ama") => ({ id: `${assessmentId}${studentId}`, assessmentId, studentId, score, submittedAt: `2026-10-${day}T09:00:00.000Z` }) as Submission;
const subjects = [{ id: "ict", name: "ICT", color: "#123456" }];

describe("badges (spec section 38.6)", () => {
  test("bronze from 50%, silver from 70%, gold from 85%", () => {
    const of = (score: number | null) => badgeFor({ type: "quiz", totalMarks: 20 }, score);
    assert.deepEqual([null, 0, 9.9, 10, 13.9, 14, 16.9, 17, 20].map(of), [null, null, null, "bronze", "bronze", "silver", "silver", "gold", "gold"]);
    assert.equal(badgeFor({ type: "quiz", totalMarks: 0 }, 0), null);
  });

  test("quizzes, tests and examinations earn one; assignments and projects don't", () => {
    const of = (type: AssessmentType) => badgeFor({ type, totalMarks: 20 }, 20);
    assert.deepEqual((["quiz", "test", "examination", "assignment", "project"] as const).map(of), ["gold", "gold", "gold", null, null]);
  });

  test("a student's own, newest first, without drafts or unmarked work", () => {
    const got = earnedBadges("ama", [work("a"), work("b"), work("draft", { status: "draft" }), work("waiting")], [mark("a", 10, "01"), mark("b", 18, "02"), mark("b", 20, "03", "kofi"), mark("draft", 20), mark("waiting", null)], subjects);
    assert.deepEqual(got.map((b) => [b.title, b.level, b.percent, b.subjectName]), [["b", "gold", 90, "ICT"], ["a", "bronze", 50, "ICT"]]);
  });
});
