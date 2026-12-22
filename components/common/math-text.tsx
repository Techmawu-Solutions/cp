import { Fragment, useMemo } from "react";
import katex from "katex";
// Chemistry (\ce{…}), as the equation editor offers it.
import "katex/contrib/mhchem";
import { splitMath } from "@/lib/math-syntax";
import { cn } from "@/lib/utils";

export { mathAt, splitMath } from "@/lib/math-syntax";

export const hasMath = (text: string | undefined) => !!text && splitMath(text).some((s) => s.kind !== "text");

function render(tex: string, display: boolean) {
  return katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: "ignore", trust: false, output: "htmlAndMathml" });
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
