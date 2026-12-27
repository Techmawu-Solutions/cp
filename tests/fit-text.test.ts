import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { fitText } from "@/lib/fit-text";

describe("text fitted on a canvas (the whiteboard PDF's footer)", () => {
  const measure = (s: string) => [...s].length * 10;
  test("text that fits is left as it is", () => assert.equal(fitText("Ghana · ICT", 110, measure), "Ghana · ICT"));
  test("long text ends with … and fits", () => {
    assert.equal(fitText("Ghana · Information Technology", 120, measure), "Ghana · Inf…");
  });
});
