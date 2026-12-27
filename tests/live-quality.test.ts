import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CAMERA_PROFILES, galleryColumns, outgoingProfile, pixelDensity, readQuality, videoCap } from "@/lib/live/quality";
import { GOOD_FOR, GOOD_FOR_MAX, NO_FALLBACK, POOR_FOR, nextFallback, resumeNow, type Fallback, type LinkQuality } from "@/lib/live/fallback";

const ceiling = { host: "hd", member: "standard" } as const;

describe("what a camera is sent at", () => {
  test("automatic follows the role", () => {
    assert.equal(outgoingProfile("auto", "host", {}, ceiling), "hd");
    assert.equal(outgoingProfile("auto", "member", {}, ceiling), "standard");
  });
  test("automatic comes down for a slow connection or a weak device", () => {
    assert.equal(outgoingProfile("auto", "member", { saveData: true }, ceiling), "saver");
    assert.equal(outgoingProfile("auto", "member", { effectiveType: "2g" }, ceiling), "saver");
    assert.equal(outgoingProfile("auto", "host", { effectiveType: "2g" }, ceiling), "low", "the class still needs to see the teacher");
    assert.equal(outgoingProfile("auto", "member", { effectiveType: "3g" }, ceiling), "low");
    assert.equal(outgoingProfile("auto", "member", { cores: 8, memory: 2 }, ceiling), "low");
    assert.equal(outgoingProfile("auto", "host", { cores: 4, memory: 4 }, ceiling), "standard");
  });
  test("automatic never goes over the platform's own limit", () => {
    assert.equal(outgoingProfile("auto", "member", { effectiveType: "3g" }, { host: "hd", member: "saver" }), "saver");
  });
  test("a person's own choice is taken as it is", () => {
    assert.equal(outgoingProfile("hd", "member", { effectiveType: "3g" }, ceiling), "hd");
  });
  test("every smaller copy is smaller and cheaper than the picture itself, and in order", () => {
    for (const p of Object.values(CAMERA_PROFILES)) {
      const all = [...p.layers, p];
      for (let i = 1; i < all.length; i++) {
        assert.ok(all[i - 1]!.height < all[i]!.height);
        assert.ok(all[i - 1]!.bitrate < all[i]!.bitrate);
      }
    }
  });
  test("a student's upload stays well under what the video room's defaults ask for", () => {
    const p = CAMERA_PROFILES.standard;
    assert.ok(p.bitrate + p.layers.reduce((n, l) => n + l.bitrate, 0) <= 1_100_000);
  });
});

describe("how much of a video is asked for", () => {
  const tile = { main: false, screen: false, host: false };
  const main = { ...tile, main: true };
  const screen = { main: true, screen: true, host: true };
  test("a pinned student can have the full picture", () => {
    assert.equal(videoCap("auto", main, 30), "high");
  });
  test("small tiles ask for less as more cameras come on", () => {
    assert.equal(videoCap("auto", tile, 2), "high");
    assert.equal(videoCap("auto", tile, 8), "medium");
    assert.equal(videoCap("auto", tile, 20), "low");
  });
  test("saving data keeps the teacher and drops the other tiles", () => {
    assert.equal(videoCap("saver", { ...tile, host: true }, 5), "low");
    assert.equal(videoCap("saver", tile, 5), "off");
  });
  test("audio only stops every video; falling back keeps a shared screen", () => {
    assert.equal(videoCap("audio", screen, 1), "off");
    assert.equal(videoCap("auto", screen, 1, true), "low");
    assert.equal(videoCap("auto", main, 1, true), "off");
  });
});

test("a laptop at 150% asks for the pixels it really has, a phone for no more than double", () => {
  assert.equal(pixelDensity(1.5), 1.5);
  assert.equal(pixelDensity(3), 2);
  assert.equal(pixelDensity(0.8), 1);
});
test("two people get two big gallery tiles", () => {
  assert.equal(galleryColumns(2), "grid-cols-1 sm:grid-cols-2");
  assert.match(galleryColumns(30), /xl:grid-cols-4/);
});
test("a damaged saved choice falls back to automatic", () => {
  assert.deepEqual(readQuality("{oops"), { outgoing: "auto", incoming: "auto" });
  assert.deepEqual(readQuality('{"outgoing":"8k","incoming":"audio"}'), { outgoing: "auto", incoming: "audio" });
});

describe("dropping to sound only", () => {
  /** Feeds a reading every second and returns the state at the end. */
  const run = (s: Fallback, from: number, seconds: number, q: LinkQuality) => {
    for (let t = from; t <= from + seconds * 1000; t += 1000) s = nextFallback(s, q, t);
    return s;
  };
  test("a short dip changes nothing", () => {
    let s = run(NO_FALLBACK, 0, POOR_FOR / 1000 - 5, "poor");
    s = run(s, 20_000, 1, "good");
    s = run(s, 22_000, POOR_FOR / 1000 - 5, "poor");
    assert.equal(s.audioOnly, false);
  });
  test("a connection that stays poor drops, and comes back after a longer good spell", () => {
    let s = run(NO_FALLBACK, 0, POOR_FOR / 1000 + 1, "poor");
    assert.equal(s.audioOnly, true);
    s = run(s, 20_000, GOOD_FOR / 1000 - 5, "good");
    assert.equal(s.audioOnly, true, "not yet");
    s = run(s, 45_000, 10, "excellent");
    assert.equal(s.audioOnly, false);
  });
  test("each quick relapse waits longer, up to a limit", () => {
    let s = NO_FALLBACK;
    let t = 0;
    const waits: number[] = [];
    for (let i = 0; i < 6; i++) {
      s = run(s, t, 16, "poor");
      assert.equal(s.audioOnly, true);
      waits.push(s.wait);
      t += 17_000;
      s = run(s, t, s.wait / 1000 + 1, "good");
      assert.equal(s.audioOnly, false);
      t += waits.at(-1)! + 2_000;
    }
    assert.deepEqual(waits, [30_000, 60_000, 120_000, 240_000, GOOD_FOR_MAX, GOOD_FOR_MAX]);
  });
  test("an unknown reading doesn't break a run", () => {
    let s = run(NO_FALLBACK, 0, 10, "poor");
    s = nextFallback(s, "unknown", 11_000);
    s = run(s, 12_000, 4, "lost");
    assert.equal(s.audioOnly, true);
  });
  test("asking for video back gives it at once", () => {
    const s = resumeNow(run(NO_FALLBACK, 0, 16, "poor"), 17_000);
    assert.equal(s.audioOnly, false);
    assert.equal(nextFallback(s, "poor", 18_000).audioOnly, false);
  });
});
