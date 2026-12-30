import { keepTrying } from "@/lib/keep-trying";

/**
 * Drawing LaTeX maths. The code for it (KaTeX) is large and most texts have
 * none, so components/common/math-drawn.ts brings it: at once where a page
 * imports MathText (questions, flashcards), or when the first equation shows up
 * in a lesson, an announcement or a post (RichText).
 */
type Draw = (tex: string, display: boolean) => string;

let draw: Draw | null = null;
let asked = false;
const waiting = new Set<() => void>();

export const mathsDraw = (): Draw | null => draw;

export function setMathsDraw(d: Draw): void {
  draw = d;
  waiting.forEach((tell) => tell());
}

export function onMathsReady(tell: () => void): () => void {
  waiting.add(tell);
  return () => {
    waiting.delete(tell);
  };
}

/** Downloads the drawing code once. If it can't, the next equation asks again. */
export function loadMaths(): void {
  if (draw || asked) return;
  asked = true;
  keepTrying(() => import("@/components/common/math-drawn")).catch(() => {
    asked = false;
  });
}
