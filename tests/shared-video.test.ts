import { test } from "node:test";
import assert from "node:assert/strict";
import { expectedPosition, fmtClock, outOfStep, parseVideoLink, startVideo, videoAt } from "@/lib/shared-video";

test("YouTube, Vimeo and video file links are recognised, with their start time", () => {
  assert.deepEqual(parseVideoLink("https://www.youtube.com/watch?v=Dxcc6ycZ73M"), { url: "https://www.youtube.com/watch?v=Dxcc6ycZ73M", provider: "youtube", ref: "Dxcc6ycZ73M", start: 0 });
  assert.equal(parseVideoLink("https://youtu.be/Dxcc6ycZ73M?t=90")?.start, 90);
  assert.equal(parseVideoLink("https://www.youtube.com/watch?v=Dxcc6ycZ73M&t=1m30s")?.start, 90);
  assert.equal(parseVideoLink("https://www.youtube.com/shorts/Dxcc6ycZ73M")?.ref, "Dxcc6ycZ73M");
  assert.deepEqual(parseVideoLink("  https://vimeo.com/22439234  ")?.ref, "22439234");
  assert.equal(parseVideoLink("https://example.com/lesson.mp4")?.provider, "file");
});

test("anything else is refused", () => {
  for (const link of ["", "not a link", "https://en.wikipedia.org/wiki/Internet", "https://www.youtube.com/", "javascript:alert(1)", "blob:http://localhost/abc"]) assert.equal(parseVideoLink(link), null, link);
});

test("students' players follow the teacher's clock", () => {
  const now = Date.parse("2026-10-16T10:00:00Z");
  const v = startVideo({ url: "https://youtu.be/x", provider: "youtube", ref: "x", start: 30 }, "YouTube video", new Date(now));
  assert.equal(expectedPosition(v, now + 12_000), 42);
  const paused = videoAt(v, 42, false, new Date(now + 12_000));
  assert.equal(expectedPosition(paused, now + 60_000), 42);
  // A clock slightly behind the teacher's never moves the video backwards past where it was.
  assert.equal(expectedPosition(v, now - 5_000), 30);
});

test("only a real drift moves a student's player", () => {
  assert.equal(outOfStep(10, 11.5), false);
  assert.equal(outOfStep(10, 12.5), true);
  assert.equal(outOfStep(20, 10), true);
});

test("clock labels", () => {
  assert.equal(fmtClock(0), "0:00");
  assert.equal(fmtClock(75.9), "1:15");
  assert.equal(fmtClock(3725), "1:02:05");
});
