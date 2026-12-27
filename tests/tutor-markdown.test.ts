import { test } from "node:test";
import assert from "node:assert/strict";
import { replyParts, tidyReply } from "@/lib/tutor/markdown";
import { modelName } from "@/lib/tutor/model-name";

// How Katon AI Tutor's replies are laid out (spec section 30.3).

test("steps written on one line become a numbered list", () => {
  assert.equal(
    tidyReply("Here is what to do next: 1. Check your lesson list. 2. Tell me when it appears. 3. I will then explain it."),
    "Here is what to do next:\n\n1. Check your lesson list.\n2. Tell me when it appears.\n3. I will then explain it.",
  );
});

test("numbers inside ordinary sentences are left alone", () => {
  for (const s of ["The war ended in 1945. 2. Then came peace.", "Pi is 3.14 and e is 2.72.", "See Question 1. It is about nouns.", "Add 1. Then add 2."]) assert.equal(tidyReply(s), s);
});

test("a list gets an empty line before and after it, and one that already has them is unchanged", () => {
  assert.equal(tidyReply("Types:\n- Simile\n- Metaphor\nTry one."), "Types:\n\n- Simile\n- Metaphor\n\nTry one.");
  const good = "Types:\n\n1. **Simile**\n2. Metaphor\n\nTry one.";
  assert.equal(tidyReply(good), good);
});

test("headings stand alone and bullets under a step stay with it", () => {
  assert.equal(tidyReply("Intro\n## Simile\nIt compares."), "Intro\n\n## Simile\n\nIt compares.");
  assert.equal(tidyReply("1. Simile\n   - uses like\n2. Metaphor"), "1. Simile\n   • uses like\n2. Metaphor");
});

test("code samples keep their layout, even when never closed", () => {
  assert.deepEqual(replyParts("Try:\n```python\nif x:\n    y = 1\n```\nDone."), [
    { code: false, text: "Try:" },
    { code: true, text: "if x:\n    y = 1" },
    { code: false, text: "Done." },
  ]);
  assert.deepEqual(replyParts("```\na\n  b"), [{ code: true, text: "a\n  b" }]);
});

test("an equation over several lines stays one equation", () => {
  assert.equal(tidyReply("So:\n\n$$\n\\begin{aligned}\n2x &= 8 \\\\\n x &= 4\n\\end{aligned}\n$$\n\nDone."), "So:\n\n$$ \\begin{aligned} 2x &= 8 \\\\ x &= 4 \\end{aligned} $$\n\nDone.");
  assert.equal(tidyReply("\\[\nx^2\n\\]"), "\\[ x^2 \\]");
});

test("a model's id is shown as people say it", () => {
  assert.equal(modelName("anthropic/claude-haiku-5.5"), "Claude Haiku 5.5 (Anthropic)");
  assert.equal(modelName("openai/gpt-6-luna"), "GPT 6 Luna (OpenAI)");
  assert.equal(modelName("someone/new-model"), "New Model (someone)");
});
