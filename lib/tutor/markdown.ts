const BULLET = /^\s*[-*+•]\s+/;
const NUMBER = /^\s*\d+[.)]\s+/;

/** "Do this: 1. One. 2. Two. 3. Three." written on one line becomes a line for each step. Only a run counting 1, 2, 3… counts. */
function splitSteps(line: string): string[] {
  const at: number[] = [];
  const marker = /(^|[:.!?;,)]\s+|\s[-–—]\s+)(\d+)[.)]\s+(?=[\p{L}*"“'(])/gu;
  for (let m = marker.exec(line); m; m = marker.exec(line)) if (Number(m[2]) === at.length + 1) at.push(m.index + m[1]!.length);
  if (at.length < 2) return [line];
  const parts = at.map((start, i) => line.slice(start, at[i + 1]).trim());
  const lead = line.slice(0, at[0]).trim();
  return lead ? [lead, ...parts] : parts;
}

/** An equation written over several lines goes on one, which LaTeX reads the same, because RichText draws line by line. */
const joinEquations = (text: string) => text.replace(/\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]/g, (eq) => eq.replace(/\s*\n\s*/g, " "));

/**
 * Tidies a tutor's reply into the Markdown RichText draws: each step on its
 * own line, and an empty line where a list or heading starts or ends. AI
 * models are not strict about either.
 */
export function tidyReply(text: string): string {
  const out: string[] = [];
  let last: "text" | "bullet" | "number" | "none" = "none";
  for (const raw of joinEquations(text.replace(/\r\n?/g, "\n")).split("\n")) {
    for (const line of splitSteps(raw.trimEnd())) {
      if (!line.trim()) {
        out.push("");
        last = "none";
        continue;
      }
      if (/^\s*#{1,6}\s/.test(line)) {
        out.push("", line.trim(), "");
        last = "none";
        continue;
      }
      // A bullet or a wrapped line under a numbered step stays part of that step.
      if (last === "number" && /^\s{2,}/.test(line) && !NUMBER.test(line)) {
        out.push("   " + line.trim().replace(/^[-*+]\s+/, "• "));
        continue;
      }
      const kind: "text" | "bullet" | "number" = NUMBER.test(line) ? "number" : BULLET.test(line) ? "bullet" : last === "bullet" && /^\s{2,}/.test(line) ? "bullet" : "text";
      if (last !== "none" && kind !== last) out.push("");
      out.push(kind === "bullet" ? line.replace(/^(\s*)•\s+/, "$1- ") : line);
      last = kind;
    }
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** The reply cut into ordinary text and ``` code samples. */
export function replyParts(text: string): { code: boolean; text: string }[] {
  return text
    .split(/^```[^\n]*\n([\s\S]*?)(?:^```[ \t]*$|$(?![\s\S]))/m)
    .map((part, i) => (i % 2 ? { code: true, text: part.replace(/\n$/, "") } : { code: false, text: tidyReply(part) }))
    .filter((p) => p.text);
}
