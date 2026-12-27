import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { EarlyMessages, Pacer, addInk, roundPoint } from "@/lib/live/ink";

/** A stroke as a screen that gets every message builds it. */
const line = (n: number) => Array.from({ length: n * 2 }, (_, i) => roundPoint(i / (n * 2)));

describe("live writing on the board", () => {
  test("new points join the stroke, and the whole line comes out the same", () => {
    const whole = line(600);
    let have = whole.slice(0, 2);
    for (let from = 2; from < whole.length; from += 10) have = addInk(have, from, whole.slice(from, from + 10)) ?? have;
    assert.deepEqual(have, whole);
  });
  test("points that are here already, or that skip some, change nothing", () => {
    const have = line(10);
    assert.equal(addInk(have, 4, have.slice(4, 8)), null);
    assert.equal(addInk(have, 24, [0.5, 0.5]), null);
  });
  test("someone who joined mid-stroke carries on from what they were given", () => {
    const whole = line(20);
    assert.deepEqual(addInk(whole.slice(0, 30), 26, whole.slice(26, 40)), whole);
  });
  test("a long stroke costs a small, steady amount to send", () => {
    // Six seconds at 100 points a second, sent 25 times a second, as the board does it.
    const whole = Array.from({ length: 1200 }, (_, i) => roundPoint(Math.abs(Math.sin(i * 0.013))));
    let bytes = 0;
    for (let from = 0; from < whole.length; from += 8) bytes += JSON.stringify({ k: "ink", pageId: "pg_first", id: "stk_0123456789", from, pts: whole.slice(from, from + 8) }).length;
    bytes += JSON.stringify(whole).length;
    assert.ok(bytes < 35_000, `${bytes} bytes`);
  });
});

describe("messages from someone the room hasn't introduced yet", () => {
  test("wait for them and arrive in order, once", () => {
    const early = new EarlyMessages();
    const got: string[] = [];
    early.hold("T", () => got.push("board"));
    early.hold("T", () => got.push("stroke"));
    early.hold("X", () => got.push("other"));
    early.arrived("T");
    early.arrived("T");
    assert.deepEqual(got, ["board", "stroke"]);
  });
  test("are limited, so nothing piles up", () => {
    const early = new EarlyMessages();
    let got = 0;
    for (let i = 0; i < 500; i++) early.hold("T", () => got++);
    early.arrived("T");
    assert.equal(got, 100);
  });
});

test("sending is paced, the last call still goes, and a finished stroke isn't followed by an older one", async () => {
  const pacer = new Pacer();
  const got: string[] = [];
  for (const n of ["a", "b", "c"]) pacer.run(30, false, () => got.push(n));
  assert.deepEqual(got, ["a"]);
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(got, ["a", "c"]);
  pacer.run(30, false, () => got.push("d"));
  pacer.run(30, true, () => got.push("done"));
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(got.at(-1), "done");
  assert.ok(!got.includes("d") || got.indexOf("d") < got.indexOf("done"));
});
