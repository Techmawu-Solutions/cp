import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "@/lib/api/client";
import { inTurn, passingProblem, TURN_WAIT_MS, waitsForOthers } from "@/lib/api/import-wait";

const busy = () => new ApiError(429, "IMPORTS_BUSY", "Many schools are uploading files right now. Wait a minute and try again.");

test("a file waits its turn while other schools upload", async () => {
  let asked = 0;
  let waited = 0;
  const answer = await inTurn(
    async () => {
      if (++asked < 4) throw busy();
      return "checked";
    },
    { wait: async () => void waited++ },
  );
  assert.equal(answer, "checked");
  assert.equal(waited, 3);
});

test("it stops asking after the longest wait, and says why", async () => {
  let clock = 0;
  const wait = async (ms: number) => void (clock += ms);
  await assert.rejects(inTurn(() => Promise.reject(busy()), { wait, now: () => clock }), /Many schools are uploading/);
  assert.ok(clock > TURN_WAIT_MS);
});

test("any other refusal is shown at once", async () => {
  let asked = 0;
  const refuse = async () => {
    asked++;
    throw new ApiError(422, "VALIDATION_FAILED", "The file has no rows.");
  };
  await assert.rejects(inTurn(refuse, { wait: async () => {} }), /no rows/);
  assert.equal(asked, 1);
});

test("a lost connection doesn't end the wait, a refusal does", () => {
  for (const status of [0, 429, 500, 503]) assert.ok(passingProblem(new ApiError(status, "X", "x")), String(status));
  for (const status of [401, 403, 404, 422]) assert.ok(!passingProblem(new ApiError(status, "X", "x")), String(status));
  assert.ok(!passingProblem(new Error("a bug")));
});

test("only an import still in the queue after a few seconds waits for others", () => {
  assert.ok(!waitsForOthers("queued", 1000));
  assert.ok(waitsForOthers("queued", 6000));
  assert.ok(!waitsForOthers("running", 60_000));
});
