import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { QUESTION_IMPORT_COLUMNS, QUESTION_TEMPLATE_ROWS, rowsToQuestions, splitOutsideMath } from "@/lib/question-import";

let n = 0;
const id = () => `q${++n}`;
const row = (cells: string[]) => Object.fromEntries(QUESTION_IMPORT_COLUMNS.map((c, i) => [c, cells[i] ?? ""]));

describe("question import with equations", () => {
  test("| and = inside maths don't split options or pairs", () => {
    assert.deepEqual(splitOutsideMath("$|x| = 4$|$x^2$|plain", "|"), ["$|x| = 4$", "$x^2$", "plain"]);
    assert.deepEqual(splitOutsideMath("$x + 2 = 5$=$x = 3$", "=", 2), ["$x + 2 = 5$", "$x = 3$"]);
    assert.deepEqual(splitOutsideMath("a=b=c", "=", 2), ["a", "b=c"]);
    // A price is not maths, so its | still splits.
    assert.deepEqual(splitOutsideMath("$5|$10", "|"), ["$5", "$10"]);
  });

  test("an mcq and a matching question with equations import whole", () => {
    const [mcq, match] = rowsToQuestions(
      [row(["mcq", "Solve $|x| = 3$", "2", "$x = 3$|$x = 3$ or $x = -3$|$x = -3$", "B"]), row(["matching", "Match", "3", "$x + 2 = 5$=$x = 3$|$|x| = 4$=$x = 4$ or $x = -4$"])],
      id,
    );
    assert.deepEqual(mcq!.errors, []);
    assert.deepEqual(mcq!.question!.options, ["$x = 3$", "$x = 3$ or $x = -3$", "$x = -3$"]);
    assert.equal(mcq!.question!.answer, "1");
    assert.deepEqual(match!.errors, []);
    assert.deepEqual(match!.question!.pairs, [
      { left: "$x + 2 = 5$", right: "$x = 3$" },
      { left: "$|x| = 4$", right: "$x = 4$ or $x = -4$" },
    ]);
  });

  test("every template row imports without problems", () => {
    const out = rowsToQuestions(QUESTION_TEMPLATE_ROWS.map(row), id);
    for (const r of out) assert.deepEqual(r.errors, [], `row ${r.row}`);
  });
});
