/**
 * Where LaTeX maths starts and ends in text. Shared by MathText (the page),
 * RichText and the text editor, so all three agree on what counts as maths.
 */
export type Segment = { kind: "text" | "inline" | "display"; value: string };

/**
 * Splits text into plain text and LaTeX maths:
 * - `$…$` or `\(…\)` for maths within a sentence, `$$…$$` or `\[…\]` for a centred equation
 * - a `$` only opens maths when followed by a non-space, and only closes it after a
 *   non-space and not before a digit — so prices ("$5 and $10") and spreadsheet
 *   references ("=$B$1") stay plain text; `\$` is always a literal dollar sign.
 */
export function splitMath(text: string): Segment[] {
  const out: Segment[] = [];
  let buf = "";
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("\\$", i)) {
      buf += "$";
      i += 2;
      continue;
    }
    const m = mathAt(text, i);
    if (m) {
      if (buf) out.push({ kind: "text", value: buf });
      buf = "";
      out.push({ kind: m.kind, value: m.value });
      i = m.end;
      continue;
    }
    buf += text[i];
    i++;
  }
  if (buf) out.push({ kind: "text", value: buf });
  return out;
}

/**
 * The maths that starts at `i`, by the rules above, with where it ends; null
 * when none starts there. The lesson editor reads maths with this too, so the
 * editor and the page agree on what counts as maths.
 */
export function mathAt(text: string, i: number): { kind: "inline" | "display"; value: string; end: number } | null {
  const delimited = (open: string, close: string, kind: "inline" | "display") => {
    if (!text.startsWith(open, i)) return null;
    const end = text.indexOf(close, i + open.length);
    if (end === -1) return null;
    const value = text.slice(i + open.length, end).trim();
    return value ? { kind, value, end: end + close.length } : null;
  };
  const d = delimited("$$", "$$", "display") ?? delimited("\\[", "\\]", "display") ?? delimited("\\(", "\\)", "inline");
  if (d) return d;
  if (text[i] === "$" && (i === 0 || text[i - 1] !== "\\") && text[i + 1] && !/\s/.test(text[i + 1]!)) {
    let j = i + 1;
    while ((j = text.indexOf("$", j)) !== -1) {
      const before = text[j - 1]!;
      const after = text[j + 1];
      if (before !== "\\" && !/\s/.test(before) && !(after && /\d/.test(after))) {
        return j > i + 1 ? { kind: "inline", value: text.slice(i + 1, j), end: j + 1 } : null;
      }
      j++;
    }
  }
  return null;
}

/** The equation editor's boxes (MathLive writes them as \placeholder{…}, which KaTeX can't read). */
const BOX = /\\placeholder(?:\[[^\]]*\])?\{([^{}]*)\}/g;

/** An equation from the editor as KaTeX draws it: a filled box is what's in it, an empty one a small square. `gaps` is how many are still empty. */
export function withoutBoxes(tex: string): { tex: string; gaps: number } {
  let gaps = 0;
  const drawn = tex.replace(BOX, (_, inside: string) => (inside.trim() ? inside : (gaps++, "\\square ")));
  return { tex: drawn, gaps };
}
