import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describe, test } from "node:test";
import { PRESET_BACKGROUNDS, drawnSize, pictureFor } from "@/lib/virtual-background";

const LOGO = "/backgrounds/katon-classroom.webp";

describe("a background on a phone held upright", () => {
  test("the logo wall has its own upright picture; a wide camera keeps the wide one", () => {
    assert.equal(pictureFor(LOGO, 720, 1280), "/backgrounds/katon-classroom-tall.webp");
    assert.equal(pictureFor(LOGO, 1280, 720), LOGO);
    assert.equal(pictureFor(LOGO, 720, 720), LOGO);
  });
  test("a picture with no upright version, or the teacher's own, is used as it is", () => {
    assert.equal(pictureFor("/backgrounds/library.svg", 720, 1280), "/backgrounds/library.svg");
    assert.equal(pictureFor("data:image/jpeg;base64,AA", 720, 1280), "data:image/jpeg;base64,AA");
  });
  test("every picture offered is there, in both shapes", () => {
    for (const { src } of PRESET_BACKGROUNDS) for (const [w, h] of [[1280, 720], [720, 1280]] as const) assert.ok(existsSync(`public${pictureFor(src, w, h)}`), src);
  });
  test("the camera keeps its shape, with its longer side at most 1280", () => {
    assert.deepEqual(drawnSize(720, 1280), { w: 720, h: 1280 });
    assert.deepEqual(drawnSize(1080, 1920), { w: 720, h: 1280 });
    assert.deepEqual(drawnSize(1920, 1080), { w: 1280, h: 720 });
    assert.deepEqual(drawnSize(640, 480), { w: 640, h: 480 });
  });
});
