import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { pageOnServer } from "@/lib/api/mode";
import { afterAnswer, cardsToSave, gapText, moveRow, rowProblem, type CardRow } from "@/lib/flashcards";

const row = (key: string, front = "", back = "", hint = ""): CardRow => ({ key, id: null, front, back, hint });

describe("flashcards (spec section 30.4)", () => {
  test("a card to see again today goes to the end with its new dates; the others leave", () => {
    const next = { again: 0, hard: 0, good: 8, easy: 12 };
    const queue = [
      { id: "a", next_days: next },
      { id: "b", next_days: next },
    ];
    const learning = { again: 0, hard: 0, good: 1, easy: 4 };
    const again = afterAnswer(queue, { again_today: true, next_days: learning });
    assert.deepEqual(again, [
      { id: "b", next_days: next },
      { id: "a", next_days: learning },
    ]);
    assert.deepEqual(afterAnswer(again, { again_today: false, next_days: next }).map((c) => c.id), ["a"]);
    assert.deepEqual(afterAnswer([], { again_today: true, next_days: next }), []);
  });

  test("says when an answer brings the card back", () => {
    assert.deepEqual([0, 1, 4].map(gapText), ["Again today", "Tomorrow", "In 4 days"]);
  });

  test("empty rows aren't sent, and half-written ones are pointed out", () => {
    const rows = [row("1", " What? ", " This ", " "), row("2"), row("3", "Only a question"), row("4", "", "Only an answer")];
    assert.deepEqual(cardsToSave(rows.slice(0, 2)), [{ id: null, front: "What?", back: "This", hint: null }]);
    assert.deepEqual(rows.map(rowProblem), [null, null, "Write the answer", "Write the question"]);
  });

  test("cards move one place and stay inside the deck", () => {
    const rows = [row("1"), row("2")];
    assert.deepEqual(moveRow(rows, 0, 1).map((r) => r.key), ["2", "1"]);
    assert.equal(moveRow(rows, 0, -1), rows);
    assert.equal(moveRow(rows, 1, 1), rows);
  });

  test("the pages run on the server", () => {
    const school = new Set(["identity", "school"] as const);
    for (const p of ["/teacher/flashcards", "/teacher/flashcards/x", "/student/flashcards", "/student/flashcards/x", "/student/flashcards/study"]) {
      assert.equal(pageOnServer(p, school), true, p);
      assert.equal(pageOnServer(p, new Set(["identity"])), false, p);
    }
  });
});
