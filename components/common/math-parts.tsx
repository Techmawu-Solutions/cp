"use client";

import { Fragment, useEffect, useMemo, useSyncExternalStore } from "react";
import { splitMath } from "@/lib/math-syntax";
import { loadMaths, mathsDraw, onMathsReady } from "@/lib/maths";
import { cn } from "@/lib/utils";

/**
 * Text with LaTeX maths rendered by KaTeX. Invalid LaTeX is shown in red
 * rather than breaking the page; screen readers get MathML. Where the page
 * doesn't have the drawing code yet, an equation shows as typed until it comes.
 */
export function MathText({ text, className }: { text: string; className?: string }) {
  const parts = useMemo(() => splitMath(text), [text]);
  const draw = useSyncExternalStore(onMathsReady, mathsDraw, mathsDraw);
  const plain = parts.length === 1 && parts[0]!.kind === "text";
  const missing = !draw && parts.some((p) => p.kind !== "text");
  useEffect(() => {
    if (missing) loadMaths();
  }, [missing]);
  if (plain) return className ? <span className={className}>{text}</span> : <>{text}</>;
  return (
    <span className={cn("math-text", className)}>
      {parts.map((p, i) => {
        if (p.kind === "text") return <Fragment key={i}>{p.value}</Fragment>;
        const shape = p.kind === "display" ? "math-display" : "math-inline";
        return draw ? (
          <span key={i} className={shape} dangerouslySetInnerHTML={{ __html: draw(p.value, p.kind === "display") }} />
        ) : (
          <span key={`${i}-typed`} className={shape} data-no-translate>
            {p.value}
          </span>
        );
      })}
    </span>
  );
}
