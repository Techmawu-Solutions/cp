import assert from "node:assert/strict";
import { describe, test } from "node:test";
import katex from "katex";
import { withoutBoxes } from "@/lib/math-syntax";

describe("the equation editor's boxes", () => {
  test("empty boxes are counted and drawn as squares KaTeX can read", () => {
    const { tex, gaps } = withoutBoxes("\\frac{\\sqrt[n]{\\placeholder{}}}{\\placeholder{}}");
    assert.equal(gaps, 2);
    assert.doesNotThrow(() => katex.renderToString(tex, { throwOnError: true }));
  });
  test("a filled box is what's in it, and other equations stay as they are", () => {
    assert.deepEqual(withoutBoxes("\\frac{\\placeholder[a]{x}}{2}"), { tex: "\\frac{x}{2}", gaps: 0 });
    assert.deepEqual(withoutBoxes("a^2"), { tex: "a^2", gaps: 0 });
  });
});
