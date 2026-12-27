import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogueCode, withCodes } from "@/lib/catalogue-code";

// The same list is in cpback's tests/Feature/Academic/CatalogueTest.php.
const CASES: [string, string[], string][] = [
  ["Robotics", [], "ROBO"], ["General Science", [], "GSCI"], ["Religious and Moral Education", [], "RME"], ["Art", [], "ART"],
  ["Ciências da Computação", [], "CCOM"], ["Management in Living", [], "MLIV"], ["Robotics", ["ROBO", "ROBO2"], "ROBO3"],
  ["Physical Education and Health (Elective)", ["PEHE"], "PEHE2"], ["C", [], "C2"], ["The", [], "THE"], ["???", [], "CODE"], ["One Two Three Four Five Six Seven", [], "OTTFF"],
];

test("a code is made from the name, and never one in use", () => {
  for (const [name, taken, code] of CASES) assert.equal(catalogueCode(name, taken), code, name);
  assert.equal(catalogueCode("Robotics", ["robo"]), "ROBO2");
});

test("a file's rows get codes that no other row has", () => {
  const rows = [{ code: "", name: "Robotics" }, { code: "ROBO2", name: "Typed" }, { code: "", name: "Robots" }, { code: "", name: "" }];
  assert.deepEqual(withCodes(rows, ["ROBO"]).map((r) => r.code), ["ROBO3", "ROBO2", "ROBO4", ""]);
});
