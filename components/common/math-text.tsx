// The drawing code comes with the page here, so a question never waits for its equations.
import "@/components/common/math-drawn";
import { splitMath } from "@/lib/math-syntax";

export { MathText } from "@/components/common/math-parts";
export { mathAt, splitMath } from "@/lib/math-syntax";

export const hasMath = (text: string | undefined) => !!text && splitMath(text).some((s) => s.kind !== "text");
