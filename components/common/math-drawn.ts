import katex from "katex";
// Chemistry (\ce{…}), as the equation editor offers it.
import "katex/contrib/mhchem";
import { setMathsDraw } from "@/lib/maths";

// KaTeX sets matrix rows too close for fractions: one row's denominator lands on the next row.
const TALL_ROWS = /\\begin\{(?:[bBpvV]?matrix|array|cases)\}[\s\S]*?\\[dt]?frac/;

setMathsDraw((tex, display) => {
  const macros = TALL_ROWS.test(tex) ? { "\\arraystretch": "1.6" } : undefined;
  return katex.renderToString(tex, { macros, displayMode: display, throwOnError: false, strict: "ignore", trust: false, output: "htmlAndMathml" });
});
