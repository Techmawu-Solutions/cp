let sans: string | null = null;
let serif: string | null = null;

/** The page's reading font, for text drawn on a canvas, which can't use CSS classes. */
export function canvasSans(): string {
  if (typeof document === "undefined") return "sans-serif";
  return (sans ??= getComputedStyle(document.body).fontFamily || "sans-serif");
}

/** The page's heading font, for text drawn on a canvas. */
export function canvasSerif(): string {
  if (typeof document === "undefined") return "serif";
  return (serif ??= getComputedStyle(document.body).getPropertyValue("--font-source-serif").trim() || "serif");
}
