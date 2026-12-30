import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { isSafeLink, restrictElement } from "@/lib/safe-document";

/** Just enough of a page element: these tests run without a browser. */
const element = (nodeName: string, attrs: Record<string, string> = {}) => ({
  nodeName, attrs,
  hasAttribute: (n: string) => n in attrs,
  getAttribute: (n: string) => attrs[n] ?? null,
  setAttribute: (n: string, v: string) => void (attrs[n] = v),
  removeAttribute: (n: string) => void delete attrs[n],
});
const after = (nodeName: string, attrs?: Record<string, string>) => {
  const e = element(nodeName, attrs);
  restrictElement(e as unknown as Node);
  return e.attrs;
};

describe("what a Word file shows in the viewer", () => {
  test("a web page inside it can't run code or act as the reader", () => assert.deepEqual(after("IFRAME"), { sandbox: "" }));

  test("links that run code stop being links", () => {
    for (const href of ["javascript:alert(1)", " JavaScript:alert(1)", "java\nscript:alert(1)", "\u0001javascript:alert(1)", "data:text/html,<script>", "vbscript:x", "blob:https://x/y", "file:///c:/x"]) {
      assert.equal(isSafeLink(href), false, href);
      assert.deepEqual(after("A", { href }), {});
    }
  });

  test("ordinary links work, web ones in a new tab", () => {
    assert.deepEqual(after("A", { href: "https://example.org/a" }), { href: "https://example.org/a", target: "_blank", rel: "noopener noreferrer" });
    for (const href of ["mailto:a@school.test", "#page2"]) assert.deepEqual(after("A", { href }), { href });
    assert.deepEqual(after("P"), {});
  });
});
