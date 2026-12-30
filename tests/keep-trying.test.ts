import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { keepTrying } from "@/lib/keep-trying";

describe("downloading a part of the app again", () => {
  const failing = (times: number) => {
    let asked = 0;
    return { load: () => (++asked <= times ? Promise.reject(new Error("lost")) : Promise.resolve("code")), asked: () => asked };
  };

  test("stops at the first answer", async () => {
    const part = failing(2);
    assert.equal(await keepTrying(part.load, 5, 1), "code");
    assert.equal(part.asked(), 3);
  });

  test("gives up after the last try, with the reason", async () => {
    const part = failing(9);
    await assert.rejects(keepTrying(part.load, 3, 1), /lost/);
    assert.equal(part.asked(), 3);
  });
});
