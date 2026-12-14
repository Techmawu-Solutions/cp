import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { markableKind, numberMarks, writtenComments } from "@/lib/document-marks";
import type { DocumentMark } from "@/lib/types";

const mark = (id: string, page: number, x: number, y: number, kind: DocumentMark["kind"] = "comment", text?: string): DocumentMark => ({ id, page, x, y, kind, text, createdAt: "2026-12-14T10:00:00Z" });

describe("marking on the document (spec section 37.2)", () => {
  test("marks PDFs and pictures only", () => {
    assert.equal(markableKind("Report.PDF"), "pdf");
    assert.equal(markableKind("photo.jpeg"), "image");
    assert.equal(markableKind("scan.webp"), "image");
    assert.equal(markableKind("essay.docx"), null);
    assert.equal(markableKind("noextension"), null);
  });

  test("numbers comments in reading order, leaving ticks and crosses out", () => {
    const n = numberMarks([mark("c", 2, 0.1, 0.1), mark("t", 1, 0.5, 0.05, "tick"), mark("b", 1, 0.9, 0.5), mark("a", 1, 0.2, 0.5), mark("top", 1, 0.8, 0.2)]);
    assert.deepEqual([...n.entries()], [
      ["top", 1],
      ["a", 2],
      ["b", 3],
      ["c", 4],
    ]);
    assert.equal(n.has("t"), false);
  });

  test("counts only comments with words in them", () => {
    assert.equal(writtenComments([mark("a", 1, 0, 0, "comment", "Good"), mark("b", 1, 0, 0, "comment", "  "), mark("c", 1, 0, 0, "cross")]), 1);
    assert.equal(writtenComments(undefined), 0);
  });
});
