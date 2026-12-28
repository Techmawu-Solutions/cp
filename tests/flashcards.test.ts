import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { pageOnServer } from "@/lib/api/mode";
import { addCards, afterAnswer, cardsToSave, gapText, masteryBySubject, masteryOf, MAX_CARDS, moveRow, rowProblem, settingsOf, toPicture, type CardRow } from "@/lib/flashcards";

const row = (key: string, front = "", back = "", hint = ""): CardRow => ({ key, id: null, front, back, hint, frontPicture: null, backPicture: null });

describe("flashcards (spec section 30.4)", () => {
  test("a card to see again today goes to the end with its new dates; the others leave", () => {
    const next = { again: 0, hard: 0, good: 8, easy: 12 };
    const queue = [
      { id: "a", next_days: next, often_forgotten: false },
      { id: "b", next_days: next, often_forgotten: false },
    ];
    const learning = { again: 0, hard: 0, good: 1, easy: 4 };
    const again = afterAnswer(queue, { again_today: true, next_days: learning, often_forgotten: true });
    assert.deepEqual(again, [
      { id: "b", next_days: next, often_forgotten: false },
      { id: "a", next_days: learning, often_forgotten: true },
    ]);
    assert.deepEqual(afterAnswer(again, { again_today: false, next_days: next, often_forgotten: false }).map((c) => c.id), ["a"]);
    assert.deepEqual(afterAnswer([], { again_today: true, next_days: next, often_forgotten: false }), []);
  });

  test("says when an answer brings the card back", () => {
    assert.deepEqual([0, 1, 4].map(gapText), ["Again today", "Tomorrow", "In 4 days"]);
  });

  test("empty rows aren't sent, and half-written ones are pointed out", () => {
    const rows = [row("1", " What? ", " This ", " "), row("2"), row("3", "Only a question"), row("4", "", "Only an answer")];
    assert.deepEqual(cardsToSave(rows.slice(0, 2)), [{ id: null, front: "What?", back: "This", hint: null, front_image: null, back_image: null }]);
    assert.deepEqual(rows.map(rowProblem), [null, null, "Write the answer, or add a picture", "Write the question, or add a picture"]);
  });

  test("a picture can stand in for the words, and goes back as its file id once it's stored", () => {
    const r: CardRow = { ...row("1"), frontPicture: toPicture({ file_id: "f1", url: "https://files.example/leaf.png" }), backPicture: { src: "data:image/png;base64,AAA", fileId: null } };
    assert.equal(rowProblem(r), null);
    assert.deepEqual(cardsToSave([r]), [{ id: null, front: "", back: "", hint: null, front_image: "f1", back_image: "data:image/png;base64,AAA" }]);
    assert.equal(toPicture(null), null);
    // Still being checked: nothing to show yet, but it isn't lost.
    assert.deepEqual(toPicture({ file_id: "f1", url: null }), { src: "", fileId: "f1" });
  });

  test("suggested cards follow the written ones and never overfill the deck", () => {
    let n = 0;
    const key = () => `new${++n}`;
    const rows = addCards([row("1", "a", "b"), row("2")], [{ front: "c", back: "d", hint: null }], key);
    assert.deepEqual(rows.map((r) => [r.key, r.front, r.hint]), [["1", "a", ""], ["new1", "c", ""]]);
    const many = Array.from({ length: MAX_CARDS }, (_, i) => row(String(i), "a", "b"));
    assert.equal(addCards(many, [{ front: "c", back: "d", hint: null }], key).length, MAX_CARDS);
  });

  test("cards move one place and stay inside the deck", () => {
    const rows = [row("1"), row("2")];
    assert.deepEqual(moveRow(rows, 0, 1).map((r) => r.key), ["2", "1"]);
    assert.equal(moveRow(rows, 0, -1), rows);
    assert.equal(moveRow(rows, 1, 1), rows);
  });

  test("a deck's settings keep what's on offer, and anything else becomes the usual choice", () => {
    assert.deepEqual(settingsOf({ new_per_day: 5, longest_gap_days: 30, forgotten_after: 4 }), { new_per_day: 5, longest_gap_days: 30, forgotten_after: 4 });
    assert.deepEqual(settingsOf({ new_per_day: 7, longest_gap_days: 1, forgotten_after: 0 }), { new_per_day: 20, longest_gap_days: 365, forgotten_after: 8 });
    assert.deepEqual(settingsOf(undefined), { new_per_day: 20, longest_gap_days: 365, forgotten_after: 8 });
  });

  test("the pages run on the server", () => {
    const school = new Set(["identity", "school"] as const);
    for (const p of ["/teacher/flashcards", "/teacher/flashcards/x", "/student/flashcards", "/student/flashcards/x", "/student/flashcards/study"]) {
      assert.equal(pageOnServer(p, school), true, p);
      assert.equal(pageOnServer(p, new Set(["identity"])), false, p);
    }
  });

  test("mastery adds up a subject's decks, and is 100% only when every card is known well", () => {
    const deck = (id: string, subject: string, cards: number, known: number, fresh: number, due = 0) => ({ course: { id, subject, color: "#111" }, counts: { cards, known, new: fresh, due } });
    const rows = masteryBySubject([deck("m", "Mathematics", 10, 4, 3, 2), deck("i", "ICT", 200, 199, 0), deck("m", "Mathematics", 10, 1, 9, 0), deck("e", "English", 0, 0, 0)]);
    assert.deepEqual(rows.map((r) => [r.subject, r.cards, r.known, r.learning, r.due, r.percent]), [
      ["ICT", 200, 199, 1, 0, 99],
      ["Mathematics", 20, 5, 3, 2, 25],
    ]);
    assert.deepEqual(masteryOf([]), { cards: 0, known: 0, learning: 0, due: 0, percent: 0 });
  });
});
