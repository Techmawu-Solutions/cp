import { test } from "node:test";
import assert from "node:assert/strict";
import { roundTrip } from "@/lib/rich-text";
import { plainText } from "@/lib/plain-text";
import { lessonHtml } from "@/lib/scorm/export";

// The text editor saves Markdown (spec section 26, "Formatting text"): what it writes must read back the same, and maths must never be escaped.

test("the editor keeps LaTeX exactly as typed", () => {
  for (const src of ["Solve $x_1 * y_2 = \\frac{a}{b}$ now.", "$$\\sum_{i=1}^{n} i = \\{1,2\\} \\\\ x$$"]) assert.equal(roundTrip(src), src);
  assert.equal(roundTrip("\\(a_b\\) and \\[c_d\\]"), "$a_b$ and $$c_d$$");
  assert.equal(roundTrip("Price is $5 and $6"), "Price is $5 and $6");
});

test("the editor's formatting survives a save", () => {
  const src = "## Head\n\nThe **internet** is *big*.\n\n- one\n- two\n\n1. a\n2. b\n\n> q\n\n[l](https://x.org) ~~s~~\n\n### Small";
  assert.equal(roundTrip(src), src);
  // Characters Markdown would read as formatting are escaped, and RichText shows them plainly.
  assert.equal(roundTrip("a_b and 5 * 3"), "a\\_b and 5 \\* 3");
});

test("plainText drops the formatting for previews and notifications", () => {
  assert.equal(plainText("## Head\n\nThe **internet** is *big* a\\_b, see [this](https://x.org).\n\n- one"), "Head\n\nThe internet is big a_b, see this.\n\none");
  assert.equal(plainText("Keep $x_1$ and 5 * 3"), "Keep $x_1$ and 5 * 3");
});

test("SCORM export turns the editor's text into safe HTML", () => {
  const html = lessonHtml("## Head\n\nThe **internet** is *big* a\\_b and $x_1 * y$.\n\n1. a\n2. b\n\n> quoted\n\n[l](https://x.org) [bad](javascript:alert(1)) <script>x</script>");
  assert.match(html, /<h2>Head<\/h2>/);
  assert.match(html, /<strong>internet<\/strong> is <em>big<\/em> a_b and \$x_1 \* y\$\./);
  assert.match(html, /<ol>\n<li>a<\/li>\n<li>b<\/li>\n<\/ol>/);
  assert.match(html, /<blockquote>\n<p>quoted<\/p>\n<\/blockquote>/);
  assert.match(html, /<a href="https:\/\/x.org"/);
  assert.doesNotMatch(html, /href="javascript/);
  assert.doesNotMatch(html, /<script>/);
});
