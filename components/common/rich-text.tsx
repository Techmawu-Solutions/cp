import { Fragment, type ReactNode } from "react";
import { MathText } from "@/components/common/math-parts";
import { mathAt } from "@/lib/math-syntax";

export { plainText } from "@/lib/plain-text";
import { cn } from "@/lib/utils";

/**
 * Renders the Markdown that lesson text, section and work descriptions,
 * announcements and forum posts are written in, as the editor
 * (components/common/rich-text-editor.tsx) saves it:
 * - `##` headings and `###` sub-headings, paragraphs, line breaks;
 * - `-` bullet lists, `1.` numbered lists, `>` quotes;
 * - `**bold**`, `*italic*`, `~~struck~~`, `[links](https://…)`;
 * - LaTeX maths (`$…$`, `$$…$$`), which is never touched by the Markdown rules.
 * Nothing is read as HTML: text is always text, and links open only http(s),
 * mailto and the platform's own pages.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  return <div className={cn("prose-lesson", className)}>{blocks(text)}</div>;
}

const BULLET = /^\s*[-*+]\s+/;
const NUMBER = /^\s*(\d+)[.)]\s+/;

function blocks(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  text
    .replace(/\r\n?/g, "\n")
    .trim()
    .split(/\n\s*\n/)
    .forEach((block, i) => {
      const lines = block.split("\n");
      const heading = /^(#{1,6})\s+(.*)$/.exec(lines[0]!.trim());
      if (heading) {
        const body = heading[2]!.replace(/\s+#+\s*$/, "");
        out.push(heading[1]!.length <= 2 ? <h2 key={`${i}h`}>{inline(body)}</h2> : <h3 key={`${i}h`}>{inline(body)}</h3>);
        if (lines.length > 1) out.push(...blocks(lines.slice(1).join("\n")).map((n, j) => <Fragment key={`${i}r${j}`}>{n}</Fragment>));
        return;
      }
      if (lines.every((l) => l.trimStart().startsWith(">"))) {
        out.push(<blockquote key={i}>{blocks(lines.map((l) => l.trimStart().replace(/^>\s?/, "")).join("\n"))}</blockquote>);
        return;
      }
      if (lines.every((l) => BULLET.test(l) || (l.startsWith("  ") && l.trim() !== ""))) {
        out.push(<ul key={i}>{items(lines, BULLET)}</ul>);
        return;
      }
      if (NUMBER.test(lines[0]!) && lines.every((l) => NUMBER.test(l) || (l.startsWith("  ") && l.trim() !== ""))) {
        const start = Number(NUMBER.exec(lines[0]!)![1]);
        out.push(
          <ol key={i} start={start !== 1 ? start : undefined}>
            {items(lines, NUMBER)}
          </ol>,
        );
        return;
      }
      out.push(<p key={i}>{lineBreaks(lines)}</p>);
    });
  return out;
}

/** List items; an indented line continues the item above it. */
function items(lines: string[], marker: RegExp) {
  const list: string[] = [];
  for (const l of lines) {
    if (marker.test(l)) list.push(l.replace(marker, ""));
    else if (list.length) list[list.length - 1] += "\n" + l.trim();
  }
  return list.map((item, j) => <li key={j}>{lineBreaks(item.split("\n"))}</li>);
}

function lineBreaks(lines: string[]) {
  return lines.map((l, j) => (
    <Fragment key={j}>
      {j > 0 && <br />}
      {inline(l.replace(/(\s{2,}|\\)$/, ""))}
    </Fragment>
  ));
}

const ESCAPABLE = new Set("\\`*_{}[]()#+-.!~|<>$".split(""));

/** Bold, italic, struck text, links and escapes; maths is passed on whole to MathText. */
function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  let buf = "";
  const flush = () => {
    if (buf) out.push(<MathText key={out.length} text={buf} />);
    buf = "";
  };
  let i = 0;
  while (i < s.length) {
    const math = mathAt(s, i);
    if (math) {
      buf += s.slice(i, math.end);
      i = math.end;
      continue;
    }
    const c = s[i]!;
    if (c === "\\" && ESCAPABLE.has(s[i + 1] ?? "")) {
      // A dollar stays escaped, so MathText shows it as a dollar sign.
      buf += s[i + 1] === "$" ? "\\$" : s[i + 1];
      i += 2;
      continue;
    }
    const wrapped = (open: string, close: string, wordStart = false) => {
      if (!s.startsWith(open, i) || /\s/.test(s[i + open.length] ?? " ")) return null;
      if (wordStart && i > 0 && /[\p{L}\p{N}]/u.test(s[i - 1]!)) return null;
      let j = i + open.length + 1;
      while ((j = s.indexOf(close, j)) !== -1) {
        // A single * or _ doesn't close on half of a ** or __.
        const half = close.length === 1 && (s[j + 1] === close || s[j - 1] === close);
        if (!/\s/.test(s[j - 1]!) && s[j - 1] !== "\\" && !half) return { inner: s.slice(i + open.length, j), end: j + close.length };
        j++;
      }
      return null;
    };
    const bold = wrapped("**", "**") ?? wrapped("__", "__", true);
    if (bold) {
      flush();
      out.push(<strong key={out.length}>{inline(bold.inner)}</strong>);
      i = bold.end;
      continue;
    }
    const struck = wrapped("~~", "~~");
    if (struck) {
      flush();
      out.push(<s key={out.length}>{inline(struck.inner)}</s>);
      i = struck.end;
      continue;
    }
    const italic = wrapped("*", "*") ?? wrapped("_", "_", true);
    if (italic) {
      flush();
      out.push(<em key={out.length}>{inline(italic.inner)}</em>);
      i = italic.end;
      continue;
    }
    if (c === "[") {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(s.slice(i));
      if (link) {
        flush();
        const href = link[2]!;
        const safe = /^(https?:\/\/|mailto:|\/(?!\/))/i.test(href);
        out.push(
          safe ? (
            <a key={out.length} href={href} target={href.startsWith("/") ? undefined : "_blank"} rel="noopener noreferrer">
              {inline(link[1]!)}
            </a>
          ) : (
            <Fragment key={out.length}>{inline(link[1]!)}</Fragment>
          ),
        );
        i += link[0].length;
        continue;
      }
    }
    buf += c;
    i++;
  }
  flush();
  return out;
}
