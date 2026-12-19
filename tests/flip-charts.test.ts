import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { thumbPage, titledPages } from "@/lib/api/flip-charts";

/**
 * Saved flip charts on the server (cpback Phase 6d): a listed chart's first
 * page shows its pictures from their addresses, and pages added to a course
 * are titled one by one.
 */

describe("flip charts", () => {
  test("a thumbnail swaps file references for addresses and drops pictures without one", () => {
    const page = thumbPage({
      id: "p1",
      strokes: [
        { id: "a", by: "t", color: "#000", size: 2, pts: [0, 0, 1, 1] },
        { id: "b", by: "t", kind: "image", color: "#000", size: 1, pts: [0, 0, 0.5, 0.5], src: "file:F1" },
        { id: "c", by: "t", kind: "image", color: "#000", size: 1, pts: [0, 0, 0.5, 0.5], src: "file:F2" },
      ],
      background: { file_id: "F3", url: "https://files.example/bg", width: 1600, height: 900, label: "worksheet.pdf · page 1" },
      pictures: { "file:F1": "https://files.example/one" },
    });
    assert.ok(page);
    assert.deepEqual(
      page.strokes.map((s) => s.src ?? null),
      [null, "https://files.example/one"],
    );
    assert.deepEqual(page.background, { url: "https://files.example/bg", w: 1600, h: 900, label: "worksheet.pdf · page 1" });
    assert.equal(thumbPage(null), null);
  });

  test("a background still being checked is left off", () => {
    const page = thumbPage({ id: "p", strokes: [], background: { file_id: "F", url: null, width: 10, height: 10, label: null }, pictures: {} });
    assert.equal(page?.background, undefined);
  });

  test("pages for a course are numbered only when there are several", () => {
    assert.deepEqual(titledPages("Whiteboard — Cells", ["a"]), [{ title: "Whiteboard — Cells", image: "a" }]);
    assert.deepEqual(
      titledPages("Whiteboard — Cells", ["a", "b"]).map((p) => p.title),
      ["Whiteboard — Cells (page 1)", "Whiteboard — Cells (page 2)"],
    );
  });
});
