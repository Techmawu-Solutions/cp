"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import katex from "katex";
import { Loader2, Sigma } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { renderMath, type MathAsset } from "@/components/classroom/board-math";
import { VisualMathField, type VisualMathHandle } from "@/components/common/visual-math-field";
import { MathText } from "@/components/common/math-text";
import { withoutBoxes } from "@/lib/math-syntax";
import { cn } from "@/lib/utils";

/** Buttons that insert LaTeX at the cursor; "|" marks where the cursor goes. A label between dollar signs is drawn as maths. */
const PALETTE: { label: string; tex: string; title: string }[] = [
  { label: "a/b", tex: "\\frac{|}{}", title: "Fraction" },
  { label: "√", tex: "\\sqrt{|}", title: "Square root" },
  { label: "ⁿ√", tex: "\\sqrt[n]{|}", title: "nth root" },
  { label: "x²", tex: "^{|}", title: "Power" },
  { label: "x₁", tex: "_{|}", title: "Subscript" },
  { label: "±", tex: "\\pm ", title: "Plus or minus" },
  { label: "×", tex: "\\times ", title: "Times" },
  { label: "÷", tex: "\\div ", title: "Divide" },
  { label: "≠", tex: "\\neq ", title: "Not equal" },
  { label: "≤", tex: "\\le ", title: "Less or equal" },
  { label: "≥", tex: "\\ge ", title: "Greater or equal" },
  { label: "≈", tex: "\\approx ", title: "Approximately" },
  { label: "∞", tex: "\\infty ", title: "Infinity" },
  { label: "π", tex: "\\pi ", title: "Pi" },
  { label: "θ", tex: "\\theta ", title: "Theta" },
  { label: "α", tex: "\\alpha ", title: "Alpha" },
  { label: "β", tex: "\\beta ", title: "Beta" },
  { label: "λ", tex: "\\lambda ", title: "Lambda" },
  { label: "μ", tex: "\\mu ", title: "Mu" },
  { label: "Ω", tex: "\\Omega ", title: "Omega (ohms)" },
  { label: "Δ", tex: "\\Delta ", title: "Delta (change in)" },
  { label: "∑", tex: "\\sum_{i=1}^{n} |", title: "Sum" },
  { label: "∫", tex: "\\int_{a}^{b} | \\, dx", title: "Integral" },
  { label: "lim", tex: "\\lim_{x \\to |} ", title: "Limit" },
  { label: "→", tex: "\\rightarrow ", title: "Arrow" },
  { label: "$\\vec{v}$", tex: "\\vec{|}", title: "Vector" },
  { label: "°", tex: "^{\\circ}", title: "Degrees" },
  { label: "( )", tex: "\\left( | \\right)", title: "Brackets that grow" },
  { label: "[ ]", tex: "\\begin{pmatrix} | & \\\\  & \\end{pmatrix}", title: "Matrix" },
];

const EXAMPLES: { group: string; items: { label: string; tex: string }[] }[] = [
  {
    group: "Maths",
    items: [
      { label: "Quadratic formula", tex: "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}" },
      { label: "Pythagoras", tex: "a^2 + b^2 = c^2" },
      { label: "Area of a circle", tex: "A = \\pi r^2" },
      { label: "Sum of series", tex: "\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}" },
      { label: "Integral", tex: "\\int_0^1 x^2 \\, dx = \\frac{1}{3}" },
      { label: "Simultaneous", tex: "\\begin{cases} 2x + y = 7 \\\\ x - y = 2 \\end{cases}" },
    ],
  },
  {
    group: "Physics",
    items: [
      { label: "Newton's 2nd law", tex: "\\vec{F} = m\\vec{a}" },
      { label: "Motion", tex: "s = ut + \\tfrac{1}{2}at^2" },
      { label: "Energy", tex: "E = mc^2" },
      { label: "Ohm's law", tex: "V = IR" },
      { label: "Gravitation", tex: "F = G\\frac{m_1 m_2}{r^2}" },
      { label: "Waves", tex: "v = f\\lambda" },
    ],
  },
  {
    group: "Chemistry",
    items: [
      { label: "Water", tex: "\\ce{2H2 + O2 -> 2H2O}" },
      { label: "Equilibrium", tex: "\\ce{N2 + 3H2 <=> 2NH3}" },
      { label: "Ions", tex: "\\ce{NaCl -> Na+ + Cl-}" },
    ],
  },
];

/**
 * Write an equation or formula in LaTeX (spec section 32): symbol buttons and
 * ready-made maths, physics and chemistry formulas, with a live preview of
 * exactly what goes on the board.
 */
/**
 * `forText` is for the text editor (components/common/rich-text-editor.tsx),
 * where the equation goes into the text rather than on the board; `initial`
 * is the equation being changed.
 */
export function MathDialog({ open, onOpenChange, onInsert, color, forText = false, initial = "", action, note }: { open: boolean; onOpenChange: (o: boolean) => void; onInsert: (tex: string) => void; color: string; forText?: boolean; initial?: string; action?: string; note?: string }) {
  const [tex, setTex] = useState(initial);
  // What is drawn and inserted; a box still empty means the equation isn't finished.
  const { tex: drawn, gaps } = useMemo(() => withoutBoxes(tex), [tex]);
  const [opened, setOpened] = useState(open);
  // Each opening starts from the equation being changed, or empty.
  if (open !== opened) {
    setOpened(open);
    if (open) setTex(initial);
  }
  const [preview, setPreview] = useState<{ tex: string; asset: MathAsset } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const visual = useRef<VisualMathHandle>(null);
  // The LaTeX itself, for chemistry (\ce) and for anyone who prefers typing it; closed until asked for.
  const [code, setCode] = useState(false);
  const showCode = code || /\\ce\{/.test(tex);

  // In text it is KaTeX that draws the equation, so KaTeX checks it — at once, with nothing to load.
  const textError = useMemo(() => {
    if (!forText || !drawn.trim()) return null;
    try {
      katex.renderToString(drawn, { throwOnError: true, strict: "ignore" });
      return null;
    } catch (e) {
      return e instanceof Error ? e.message.replace(/^KaTeX parse error: /, "") : "This equation can't be read";
    }
  }, [drawn, forText]);

  // On the board the equation is a picture: re-render the preview shortly after typing stops.
  useEffect(() => {
    if (forText || !drawn.trim()) return;
    let live = true;
    const t = setTimeout(() => {
      void renderMath(drawn, color).then((asset) => live && setPreview({ tex: drawn, asset }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [drawn, color, forText]);

  const board = !forText && tex.trim() && preview?.tex === drawn ? preview.asset : null;
  const current = forText ? (tex.trim() ? { error: textError } : null) : board;
  const pending = !forText && !!tex.trim() && !board;

  const insertSnippet = (snippet: string) => {
    if (!showCode && visual.current) return visual.current.insert(snippet);
    const el = area.current;
    const start = el?.selectionStart ?? tex.length;
    const end = el?.selectionEnd ?? tex.length;
    const [before, after = ""] = snippet.split("|");
    const next = tex.slice(0, start) + before + tex.slice(start, end) + after + tex.slice(end);
    setTex(next);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = start + before!.length + (end - start);
      el?.setSelectionRange(pos, pos);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sigma className="size-5" /> Equation or formula
          </DialogTitle>
          <DialogDescription>Type the equation as it looks: / makes a fraction, ^ a power, and the arrow keys move between the parts. The buttons add symbols, or start from a ready-made formula. {note ?? (forText ? "It appears in the text exactly as shown." : "It appears on everyone's board exactly as shown.")}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-1">
          {PALETTE.map((p) => (
            <button key={p.title} type="button" onClick={() => insertSnippet(p.tex)} title={p.title} aria-label={p.title} className="min-w-8 rounded-md border px-1.5 py-1 font-serif text-sm hover:bg-muted">
              <MathText text={p.label} />
            </button>
          ))}
        </div>

        {open && <VisualMathField ref={visual} value={tex} onChange={setTex} label="Equation" />}

        <div className="-mt-1 flex justify-end">
          <button type="button" className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground disabled:no-underline" onClick={() => setCode((c) => !c)} disabled={/\\ce\{/.test(tex)} aria-expanded={showCode}>
            {showCode ? "Hide the LaTeX" : "Edit as LaTeX"}
          </button>
        </div>
        {showCode && (
          <>
            <Textarea ref={area} value={tex} onChange={(e) => setTex(e.target.value)} rows={3} placeholder={"x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}"} className="font-mono text-sm" aria-label="LaTeX" data-no-translate />
            <p className="-mt-2 text-xs text-muted-foreground">Chemistry equations are written in LaTeX, as \ce{"{…}"}; the preview shows how they look.</p>
          </>
        )}

        <div className={cn("flex min-h-24 items-center justify-center overflow-auto rounded-lg border bg-white p-3 text-slate-900", current?.error && "border-destructive", !showCode && !current?.error && "hidden")} aria-live="polite">
          {!tex.trim() ? (
            <p className="text-sm text-muted-foreground">The preview appears here.</p>
          ) : pending ? (
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          ) : (
            forText ? (
              <MathText text={`$$${drawn}$$`} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- generated SVG preview
              <img src={board!.url} alt={drawn} style={{ height: Math.min(160, board!.hEx * 14) }} className="max-w-full" />
            )
          )}
        </div>
        {current?.error ? <p className="-mt-2 text-xs text-destructive">{current.error}</p> : gaps > 0 && <p className="-mt-2 text-xs text-muted-foreground">Fill in the empty boxes to finish the equation.</p>}

        <div className="space-y-2">
          {EXAMPLES.map((g) => (
            <div key={g.group} className="flex flex-wrap items-center gap-1.5">
              <span className="w-20 shrink-0 text-xs text-muted-foreground">{g.group}</span>
              {g.items.map((e) => (
                <button key={e.label} type="button" onClick={() => setTex(e.tex)} className="rounded-full border px-2 py-0.5 text-xs hover:bg-muted">
                  {e.label}
                </button>
              ))}
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!current || !!current.error || gaps > 0}
            onClick={() => {
              onInsert(drawn.trim());
              onOpenChange(false);
              setTex("");
            }}
          >
            <Sigma /> {action ?? (forText ? (initial ? "Change equation" : "Insert equation") : "Put on the board")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
