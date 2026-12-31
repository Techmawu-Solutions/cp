import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { GENERAL, groupBySubject, groupByType } from "@/lib/material-groups";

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

  test("a subject's materials in a folder for each type it has", () => {
    const doc = (id: number, fileName: string) => ({ id, type: "document" as const, fileName });
    const folders = groupByType([{ id: 1, type: "link" }, doc(2, "marks.CSV"), doc(3, "Algebra.pptx"), doc(4, "notes.docx"), { id: 5, type: "video" }, doc(6, "marks.xlsx"), doc(7, "old.pptx"), doc(8, "strange.bin")]);
    assert.deepEqual(folders.map((f) => [f.name, f.materials.map((m) => m.id)]), [
      ["Videos", [5]],
      ["PowerPoint slides", [3, 7]],
      ["Word documents", [4]],
      ["Excel sheets", [2, 6]],
      ["Other files", [8]],
      ["Links", [1]],
    ]);
    assert.deepEqual(groupByType([]), []);
  });

  test("nothing for no materials, and no General without one", () => {
    assert.deepEqual(groupBySubject([]), []);
    assert.deepEqual(groupBySubject([{ subject: maths }]).map((g) => g.id), ["MATH"]);
  });
});
