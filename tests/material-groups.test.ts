import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { GENERAL, groupBySubject } from "@/lib/material-groups";

const maths = { id: "MATH", name: "Core Mathematics" };
const english = { id: "ENG", name: "English Language" };
const biology = { id: "BIO", name: "Biology" };

describe("a student's class materials by subject (spec section 25.4)", () => {
  test("subjects by name, then those of no subject", () => {
    const groups = groupBySubject([{ id: 1, subject: null }, { id: 2, subject: english }, { id: 3, subject: maths }, { id: 4, subject: biology }, { id: 5, subject: english }]);
    assert.deepEqual(groups.map((g) => [g.name, g.materials.map((m) => m.id)]), [
      ["Biology", [4]],
      ["Core Mathematics", [3]],
      ["English Language", [2, 5]],
      ["General", [1]],
    ]);
    assert.equal(groups.at(-1)!.id, GENERAL);
  });

  test("nothing for no materials, and no General without one", () => {
    assert.deepEqual(groupBySubject([]), []);
    assert.deepEqual(groupBySubject([{ subject: maths }]).map((g) => g.id), ["MATH"]);
  });
});
