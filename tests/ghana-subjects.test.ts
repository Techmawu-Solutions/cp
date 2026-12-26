import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CATALOGUE_PROGRAMMES, CATALOGUE_SUBJECTS } from "@/lib/data/catalogue";
import { teaches } from "@/lib/school-meta";

/** Ghana's subjects by kind of school (spec section 17.1). */
describe("Ghana's subjects", () => {
  const active = CATALOGUE_SUBJECTS.filter((s) => s.active);

  test("have their own code and name, and only programmes that exist", () => {
    assert.equal(active.length, 65);
    assert.equal(new Set(CATALOGUE_SUBJECTS.map((s) => s.code)).size, CATALOGUE_SUBJECTS.length);
    assert.equal(new Set(CATALOGUE_SUBJECTS.map((s) => s.name.toLowerCase())).size, CATALOGUE_SUBJECTS.length);
    const programmes = CATALOGUE_PROGRAMMES.map((p) => p.code);
    for (const s of CATALOGUE_SUBJECTS) {
      assert.ok(s.code.length <= 8, s.code);
      assert.deepEqual(s.programmeCodes.filter((c) => !programmes.includes(c)), []);
    }
  });

  test("are shown to the schools that teach them", () => {
    const names = (school: Parameters<typeof teaches>[0]) => active.filter((s) => teaches(school, s)).map((s) => s.name);
    assert.equal(names(["SHS"]).length, 58);
    assert.ok(names(["Primary"]).includes("Our World and Our People") && !names(["Primary"]).includes("Physics"));
    assert.ok(names(["JHS"]).includes("Career Technology") && names(["JHS"]).includes("English Language"));
    assert.ok(teaches(["TVET"], {}) && teaches(["TVET"], { schoolCategories: [] }));
  });
});
