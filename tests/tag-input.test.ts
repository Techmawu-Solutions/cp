import { test } from "node:test";
import assert from "node:assert/strict";
import { splitTags } from "@/lib/tags";

test("splits on commas, trims, and drops empties and repeats in any case", () => {
  assert.deepEqual(splitTags("ICT,  Mathematics , ,ict, Core  Maths"), ["ICT", "Mathematics", "Core Maths"]);
  assert.deepEqual(splitTags(""), []);
});
