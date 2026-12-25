import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { contrast, printInk } from "@/lib/brand";

describe("a school's colour on paper", () => {
  test("keeps a colour that already reads on white", () => {
    assert.equal(printInk("#15803d"), "#15803d");
  });
  test("darkens a pale one until it reads", () => {
    for (const pale of ["#ffff00", "#ffffff", "#ea580c", "#7dd3fc"]) {
      assert.ok(contrast(printInk(pale), "#ffffff") >= 4.5, pale);
    }
  });
  test("falls back to near-black when there is no usable colour", () => {
    assert.equal(printInk(undefined), "#0f172a");
    assert.equal(printInk("green"), "#0f172a");
  });
});
