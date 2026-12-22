"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Loader2 } from "lucide-react";
import type { MathfieldElement } from "mathlive";
import { cn } from "@/lib/utils";

export interface VisualMathHandle {
  /** Puts LaTeX in at the cursor; "|" marks where the cursor goes, as in the equation palette. */
  insert: (snippet: string) => void;
}

/** A palette snippet in MathLive's form: "|" becomes the cursor, empty groups become boxes to fill. */
export const toMathLive = (snippet: string) => snippet.replace("|", "#0").replace(/\{\}/g, "{#?}");

/**
 * An equation edited as it looks, the way Word's equation editor works
 * (MathLive): typing "/" makes a fraction, "^" a power, arrow keys move
 * between the parts, and phones get a maths keyboard. It reads and writes
 * LaTeX, so everything else — saving, KaTeX on the page, the board — stays
 * as it is. MathLive uses the KaTeX fonts the app already loads.
 */
export function VisualMathField({ value, onChange, label, className, ref }: { value: string; onChange: (tex: string) => void; label: string; className?: string; ref?: Ref<VisualMathHandle> }) {
  const holder = useRef<HTMLDivElement>(null);
  const field = useRef<MathfieldElement | null>(null);
  const [ready, setReady] = useState(false);
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });

  useEffect(() => {
    let gone = false;
    void import("mathlive").then(({ MathfieldElement }) => {
      if (gone || !holder.current) return;
      MathfieldElement.fontsDirectory = null;
      MathfieldElement.soundsDirectory = null;
      const mf = new MathfieldElement();
      mf.setAttribute("aria-label", label);
      mf.smartFence = true;
      mf.style.cssText = "display:block;width:100%;min-height:3.25rem;font-size:1.5rem;padding:0.4rem 0.6rem;border-radius:0.5rem;border:1px solid var(--border);background:var(--background);color:var(--foreground)";
      mf.value = latest.current.value;
      mf.addEventListener("input", () => latest.current.onChange(mf.value));
      holder.current.appendChild(mf);
      field.current = mf;
      setReady(true);
      requestAnimationFrame(() => mf.focus());
    });
    return () => {
      gone = true;
      field.current?.remove();
      field.current = null;
    };
  }, [label]);

  // A change made elsewhere (a ready-made formula, the LaTeX box) shows in the field.
  useEffect(() => {
    const mf = field.current;
    if (mf && mf.value !== value) mf.value = value;
  }, [value, ready]);

  useImperativeHandle(ref, () => ({
    insert: (snippet: string) => {
      const mf = field.current;
      if (!mf) return latest.current.onChange(latest.current.value + snippet.replace("|", ""));
      mf.insert(toMathLive(snippet), { selectionMode: "placeholder", focus: true });
      latest.current.onChange(mf.value);
    },
  }));

  return (
    <div className={cn("relative", className)}>
      <div ref={holder} />
      {!ready && (
        <div className="flex min-h-13 items-center justify-center rounded-lg border">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      )}
    </div>
  );
}
