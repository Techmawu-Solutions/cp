import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { goesWith, withNeeds } from "@/lib/clear-items";

const needs = { schools: ["users", "classes"], users: ["chats", "lessons"], classes: ["lessons"] };

describe("what goes when something is ticked", () => {
  test("an item takes what it needs with it, all the way down", () => {
    assert.deepEqual([...withNeeds(["schools"], needs)].sort(), ["chats", "classes", "lessons", "schools", "users"]);
    assert.deepEqual([...withNeeds(["chats"], needs)], ["chats"]);
    assert.deepEqual([...withNeeds([], needs)], []);
  });
  test("the page can say what an item goes with", () => {
    assert.deepEqual(goesWith("lessons", ["users", "classes"], needs), ["users", "classes"]);
    assert.deepEqual(goesWith("lessons", ["lessons", "users"], needs), []);
    assert.deepEqual(goesWith("chats", ["classes"], needs), []);
  });
});
