import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { extraChoices, timeStage } from "@/lib/live/time-left";

describe("the end of a live class", () => {
  test("everyone is told in the last five minutes, and again in the last one", () => {
    assert.equal(timeStage(301, false), "none");
    assert.equal(timeStage(300, false), "soon");
    assert.equal(timeStage(61, false), "soon");
    assert.equal(timeStage(60, false), "last");
    assert.equal(timeStage(0, false), "last");
  });
  test("a class on a break isn't running out", () => {
    assert.equal(timeStage(30, true), "none");
  });
  test("time can be added up to six hours in all", () => {
    assert.deepEqual(extraChoices(60, 0), [5, 10, 15, 30]);
    assert.deepEqual(extraChoices(330, 15), [5, 10, 15]);
    assert.deepEqual(extraChoices(330, 30), []);
  });
});
