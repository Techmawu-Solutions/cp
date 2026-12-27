/** Text shortened with "…" until it fits `max`, for text painted on a canvas. */
export function fitText(text: string, max: number, measure: (s: string) => number): string {
  if (measure(text) <= max) return text;
  const chars = [...text];
  while (chars.length && measure(chars.join("").trimEnd() + "…") > max) chars.pop();
  return chars.join("").trimEnd() + "…";
}
