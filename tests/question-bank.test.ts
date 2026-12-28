import assert from "node:assert/strict";
import { test } from "node:test";
import { createSeed } from "@/lib/data/seed";
import { copyFromBank, fingerprint, pickQuestions } from "@/lib/question-bank";
import type { Difficulty, Question } from "@/lib/types";

const tf = (prompt: string, more: Partial<Question> = {}): Question => ({ id: prompt, type: "true_false", prompt, marks: 1, answer: "true", ...more });
const row = (id: string, difficulty: Difficulty, prompt = id) => ({ id, difficulty, question: tf(prompt) });

test("a question is the same whatever its spacing, capitals and marks, but not with another picture or answer", () => {
  assert.equal(fingerprint(tf("WiFi carries data.")), fingerprint(tf("  wifi  carries DATA. ", { marks: 5, id: "other" })));
  assert.notEqual(fingerprint(tf("WiFi carries data.")), fingerprint(tf("WiFi carries data.", { answer: "false" })));
  assert.notEqual(fingerprint(tf("What is this?")), fingerprint(tf("What is this?", { image: "data:image/png;base64,AA" })));
});

test("picking takes the named difficulties first, and no question twice", () => {
  const rows = [row("a", "easy"), row("b", "easy"), row("c", "hard"), row("d", "hard", "C"), row("e", "medium")];
  for (let i = 0; i < 20; i++) {
    const got = pickQuestions(rows, { easy: 1, medium: 0, hard: 2, any: 1 });
    assert.equal(new Set(got.map((r) => fingerprint(r.question))).size, got.length);
    assert.ok(got.filter((r) => r.difficulty === "easy").length >= 1);
    // "c" and "d" are the same question, so only one hard one can be picked.
    assert.equal(got.filter((r) => r.difficulty === "hard").length, 1);
    assert.equal(got.length, 3);
  }
  assert.deepEqual(pickQuestions(rows, { easy: 0, medium: 0, hard: 5, any: 0 }, [tf("c")]), []);
});

test("an assessment gets a copy that remembers where it came from", () => {
  const copy = copyFromBank(row("a", "easy"));
  assert.equal(copy.bankId, "a");
  assert.notEqual(copy.id, "a");
});

test("the demo's bank keeps each teacher's quiz questions once, by subject", () => {
  const db = createSeed();
  assert.ok(db.questionBank.length > 0);
  const keys = db.questionBank.map((q) => [q.schoolId, q.ownerUserId, q.subjectCode, fingerprint(q.question)].join("|"));
  assert.equal(new Set(keys).size, keys.length);
  const ids = new Set(db.questionBank.map((q) => q.id));
  for (const a of db.assessments) for (const q of a.questions) if (q.bankId) assert.ok(ids.has(q.bankId));
});
