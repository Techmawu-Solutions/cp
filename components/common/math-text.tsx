import { Fragment, useMemo } from "react";
import katex from "katex";
// Chemistry (\ce{…}), as the equation editor offers it.
import "katex/contrib/mhchem";
import { splitMath } from "@/lib/math-syntax";
import { cn } from "@/lib/utils";

export { mathAt, splitMath } from "@/lib/math-syntax";

export const hasMath = (text: string | undefined) => !!text && splitMath(text).some((s) => s.kind !== "text");

// KaTeX sets matrix rows too close for fractions: one row's denominator lands on the next row.
const TALL_ROWS = /\\begin\{(?:[bBpvV]?matrix|array|cases)\}[\s\S]*?\\[dt]?frac/;

function render(tex: string, display: boolean) {
  const macros = TALL_ROWS.test(tex) ? { "\\arraystretch": "1.6" } : undefined;
  return katex.renderToString(tex, { macros, displayMode: display, throwOnError: false, strict: "ignore", trust: false, output: "htmlAndMathml" });
}

/**
 * Text with LaTeX maths rendered by KaTeX. Invalid LaTeX is shown in red
 * rather than breaking the page; screen readers get MathML.
 */
export function MathText({ text, className }: { text: string; className?: string }) {
  const parts = useMemo(() => splitMath(text), [text]);
  if (parts.length === 1 && parts[0]!.kind === "text") return className ? <span className={className}>{text}</span> : <>{text}</>;
  return (
    <span className={cn("math-text", className)}>
      {parts.map((p, i) =>
        p.kind === "text" ? (
          <Fragment key={i}>{p.value}</Fragment>
        ) : (
          <span key={i} className={p.kind === "display" ? "math-display" : "math-inline"} dangerouslySetInnerHTML={{ __html: render(p.value, p.kind === "display") }} />
        ),
      )}
    </span>
  );
}
