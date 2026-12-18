import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { describeScheme, gradeLabels, gradeWith, OUT_OF_20, schemeOfSchool, schemeProblem, tidyScheme, WAEC, type GradingScheme } from "@/lib/grading";
import type { StoredGradingScheme } from "@/lib/types";

describe("grading schemes (spec section 38.2)", () => {
  test("WAEC bands give the highest band a score reaches", () => {
    assert.deepEqual(gradeWith(WAEC, 80), { letter: "A1", remark: "Excellent", passing: true });
    assert.equal(gradeWith(WAEC, 79.9).letter, "B2");
    assert.equal(gradeWith(WAEC, 40).letter, "E8");
    assert.deepEqual(gradeWith(WAEC, 12), { letter: "F9", remark: "Fail", passing: false });
    assert.equal(gradeWith(WAEC, 100).letter, "A1");
  });

  test("a mark scale shows marks out of the top mark, passing from the pass mark", () => {
    assert.deepEqual(gradeWith(OUT_OF_20, 50), { letter: "10", remark: "Pass", passing: true });
    assert.deepEqual(gradeWith(OUT_OF_20, 47), { letter: "9", remark: "Fail", passing: false });
    assert.equal(gradeWith(OUT_OF_20, 100).letter, "20");
    assert.equal(gradeWith(OUT_OF_20, 130).letter, "20");
  });

  test("labels run best first", () => {
    assert.deepEqual(gradeLabels(WAEC), ["A1", "B2", "B3", "C4", "C5", "C6", "D7", "E8", "F9"]);
    assert.equal(gradeLabels(OUT_OF_20).length, 21);
    assert.equal(gradeLabels(OUT_OF_20)[0], "20");
    assert.equal(describeScheme(WAEC), "A1 to F9");
    assert.equal(describeScheme(OUT_OF_20), "Marks out of 20, pass from 10");
  });

  test("problems match what the server refuses", () => {
    assert.equal(schemeProblem(WAEC), null);
    assert.equal(schemeProblem(OUT_OF_20), null);
    const bands = (b: GradingScheme["bands"]): GradingScheme => ({ kind: "bands", bands: b });
    assert.equal(schemeProblem(bands([{ minPercent: 50, label: "P", remark: "", passing: true }, { minPercent: 10, label: "F", remark: "", passing: false }])), "One band must start at 0%, so every score has a grade.");
    assert.equal(schemeProblem(bands([{ minPercent: 50, label: "A", remark: "", passing: true }, { minPercent: 0, label: "a", remark: "", passing: false }])), "Each band needs a different grade.");
    assert.equal(schemeProblem(bands([{ minPercent: 0, label: "A", remark: "", passing: true }, { minPercent: 0, label: "B", remark: "", passing: false }])), "Each band needs a different lowest percentage.");
    assert.equal(schemeProblem(bands([{ minPercent: 0, label: " ", remark: "", passing: true }, { minPercent: 50, label: "B", remark: "", passing: false }])), "Each band needs a grade.");
    assert.equal(schemeProblem(bands([{ minPercent: 0, label: "A", remark: "", passing: true }])), "Use from 2 to 20 bands.");
    assert.equal(schemeProblem({ kind: "scale", bands: [], scaleMax: 1, scalePass: 1 }), "Choose a top mark from 2 to 100.");
    assert.equal(schemeProblem({ kind: "scale", bands: [], scaleMax: 20, scalePass: 25 }), "The pass mark must be above 0 and no more than 20.");
  });

  test("tidying trims grades and puts the highest band first", () => {
    const t = tidyScheme({ kind: "bands", bands: [{ minPercent: 0, label: " F ", remark: " Fail ", passing: false }, { minPercent: 50, label: "P", remark: "Pass", passing: true }] });
    assert.deepEqual(t.bands.map((b) => [b.minPercent, b.label, b.remark]), [[50, "P", "Pass"], [0, "F", "Fail"]]);
  });

  test("a school uses its own scheme, else its country's, else WAEC", () => {
    const gradingSchemes: StoredGradingScheme[] = [
      { id: "g1", countryId: "mz", ...OUT_OF_20 },
      { id: "g2", schoolId: "own", kind: "bands", bands: [{ minPercent: 50, label: "P", remark: "Pass", passing: true }, { minPercent: 0, label: "F", remark: "Fail", passing: false }] },
    ];
    const schools = [
      { id: "own", countryId: "mz", regionId: "" },
      { id: "maputo", countryId: "mz", regionId: "" },
      { id: "lagos", countryId: "ng", regionId: "" },
    ];
    assert.equal(gradeWith(schemeOfSchool({ gradingSchemes, schools }, "own"), 60).letter, "P");
    assert.equal(schemeOfSchool({ gradingSchemes, schools }, "maputo").kind, "scale");
    assert.equal(schemeOfSchool({ gradingSchemes, schools }, "lagos"), WAEC);
    assert.equal(schemeOfSchool({ gradingSchemes, schools }, "missing"), WAEC);
  });
});
