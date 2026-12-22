import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { find, kid, kids, ommlToLatex, parseXml, textOf, type XmlNode } from "@/lib/omml-latex";
import { PAPER_TEMPLATE } from "@/lib/question-paper";

/**
 * A question paper typed in Word (.docx), read into the text format of
 * lib/question-paper.ts (spec section 27.6). Unlike a plain-text copy, it
 * keeps what Word papers are made of:
 * - Word's own equations (Insert > Equation) become LaTeX between $ signs;
 * - automatic numbering ("1.", "a)") is written out, so numbered lists work;
 * - tables give one line per cell, so options laid out in a table still read;
 * - pictures come through as [[picture:n]] markers with their data URLs.
 * Equations made with the old MathType add-in are pictures Word can't read
 * back, so they are counted and reported rather than lost silently.
 */

export interface DocxPaper {
  text: string;
  images: Record<string, string>;
  /** Equations read from Word's equation editor. */
  equations: number;
  /** Pictures a browser can't show (old MathType equations, .emf/.wmf drawings), left out. */
  skippedPictures: number;
}

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", bmp: "image/bmp" };

function base64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

interface Level {
  fmt: string;
  text: string;
  start: number;
}

const roman = (n: number) => {
  const map: [number, string][] = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
  let out = "";
  for (const [v, s] of map)
    while (n >= v) {
      out += s;
      n -= v;
    }
  return out;
};
const letter = (n: number) => {
  let s = "";
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + ((n - 1) % 26)) + s;
  return s;
};
function formatNumber(n: number, fmt: string): string {
  switch (fmt) {
    case "upperLetter":
      return letter(n).toUpperCase();
    case "lowerLetter":
      return letter(n);
    case "upperRoman":
      return roman(n).toUpperCase();
    case "lowerRoman":
      return roman(n);
    case "bullet":
    case "none":
      return "";
    default:
      return String(n);
  }
}

/** Word's list numbering: numId → its levels, read from numbering.xml. */
function readNumbering(xml: string | undefined): Map<string, Level[]> {
  const out = new Map<string, Level[]>();
  if (!xml) return out;
  const root = parseXml(xml);
  const abstract = new Map<string, Level[]>();
  for (const a of find(root, "w:abstractNum")) {
    const levels: Level[] = [];
    for (const l of kids(a, "w:lvl")) {
      levels[Number(l.attrs["w:ilvl"] ?? 0)] = { fmt: kid(l, "w:numFmt")?.attrs["w:val"] ?? "decimal", text: kid(l, "w:lvlText")?.attrs["w:val"] ?? "%1.", start: Number(kid(l, "w:start")?.attrs["w:val"] ?? 1) };
    }
    abstract.set(a.attrs["w:abstractNumId"] ?? "", levels);
  }
  for (const n of find(root, "w:num")) {
    const levels = abstract.get(kid(n, "w:abstractNumId")?.attrs["w:val"] ?? "");
    if (levels) out.set(n.attrs["w:numId"] ?? "", levels);
  }
  return out;
}

/** Styles that number their paragraphs (e.g. "List Number"): styleId → numId and level. */
function readStyleNumbering(xml: string | undefined): Map<string, { numId: string; ilvl: number }> {
  const out = new Map<string, { numId: string; ilvl: number }>();
  if (!xml) return out;
  for (const s of find(parseXml(xml), "w:style")) {
    const numPr = kid(kid(s, "w:pPr"), "w:numPr");
    const numId = kid(numPr, "w:numId")?.attrs["w:val"];
    if (numId) out.set(s.attrs["w:styleId"] ?? "", { numId, ilvl: Number(kid(numPr, "w:ilvl")?.attrs["w:val"] ?? 0) });
  }
  return out;
}

/** Reads a .docx question paper. Throws when the file isn't a Word document. */
export function readDocx(bytes: Uint8Array): DocxPaper {
  const files = unzipSync(bytes);
  const part = (name: string) => (files[name] ? strFromU8(files[name]!) : undefined);
  const documentXml = part("word/document.xml");
  if (!documentXml) throw new Error("not a Word document");

  const rels = new Map<string, string>();
  for (const r of find(parseXml(part("word/_rels/document.xml.rels") ?? "<r/>"), "Relationship")) rels.set(r.attrs.Id ?? "", r.attrs.Target ?? "");
  const numbering = readNumbering(part("word/numbering.xml"));
  const styleNumbering = readStyleNumbering(part("word/styles.xml"));
  const counters = new Map<string, number[]>();

  const images: Record<string, string> = {};
  const byTarget = new Map<string, string>();
  let equations = 0;
  let skippedPictures = 0;

  const picture = (rid: string | undefined): string => {
    const target = rid ? rels.get(rid) : undefined;
    if (!target) return "";
    const path = target.startsWith("/") ? target.slice(1) : `word/${target}`.replace(/\/[^/]+\/\.\.\//g, "/");
    const ext = path.split(".").pop()!.toLowerCase();
    const data = files[path];
    if (!data || !MIME[ext]) {
      skippedPictures++;
      return "";
    }
    let key = byTarget.get(path);
    if (!key) {
      key = String(Object.keys(images).length + 1);
      images[key] = `data:${MIME[ext]};base64,${base64(data)}`;
      byTarget.set(path, key);
    }
    return ` [[picture:${key}]] `;
  };

  const prefix = (p: XmlNode): string => {
    const pPr = kid(p, "w:pPr");
    const numPr = kid(pPr, "w:numPr");
    let numId = kid(numPr, "w:numId")?.attrs["w:val"];
    let ilvl = Number(kid(numPr, "w:ilvl")?.attrs["w:val"] ?? 0);
    if (!numId) {
      const style = styleNumbering.get(kid(pPr, "w:pStyle")?.attrs["w:val"] ?? "");
      if (!style) return "";
      ({ numId, ilvl } = style);
    }
    const levels = numbering.get(numId);
    if (!levels || numId === "0") return "";
    const count = counters.get(numId) ?? [];
    count[ilvl] = (count[ilvl] ?? (levels[ilvl]?.start ?? 1) - 1) + 1;
    // A new item at one level starts the levels under it again.
    count.length = ilvl + 1;
    counters.set(numId, count);
    const lvl = levels[ilvl];
    if (!lvl || lvl.fmt === "bullet" || lvl.fmt === "none") return "";
    return `${lvl.text.replace(/%(\d)/g, (_, k: string) => formatNumber(count[Number(k) - 1] ?? levels[Number(k) - 1]?.start ?? 1, levels[Number(k) - 1]?.fmt ?? "decimal"))} `;
  };

  // The text of a run of content: words, tabs, breaks, pictures and equations.
  const inline = (n: XmlNode): string => {
    switch (n.name) {
      case "w:t":
        return textOf(n);
      case "w:tab":
        return "\t";
      case "w:br":
      case "w:cr":
        return "\n";
      case "w:noBreakHyphen":
        return "-";
      case "w:sym":
        return n.attrs["w:char"] ? String.fromCharCode(parseInt(n.attrs["w:char"], 16) & 0xffff) : "";
      case "w:del":
      case "w:instrText":
      case "w:pPr":
      case "w:rPr":
        return "";
      case "m:oMathPara": {
        const maths = kids(n, "m:oMath").map((m) => ommlToLatex(m).trim()).filter(Boolean);
        equations += maths.length;
        return maths.map((m) => ` $$${m}$$ `).join("");
      }
      case "m:oMath": {
        const m = ommlToLatex(n).trim();
        if (!m) return "";
        equations++;
        // A marker keeps two equations side by side from reading as one "$$"; it becomes a space there.
        return `$${m}$\u2060`;
      }
      case "w:drawing": {
        const blip = find(n, "a:blip")[0];
        return picture(blip?.attrs["r:embed"] ?? blip?.attrs["r:link"]);
      }
      case "mc:AlternateContent": {
        // Newer Word keeps a shape and an older copy of it: read the first that gives something.
        const choice = inline(kid(n, "mc:Choice") ?? { name: "", attrs: {}, children: [] });
        return choice.trim() ? choice : inline(kid(n, "mc:Fallback") ?? { name: "", attrs: {}, children: [] });
      }
      case "w:pict":
      case "w:object": {
        const data = find(n, "v:imagedata")[0];
        // An embedded object (MathType) shows a picture Word can read but a browser can't.
        return picture(data?.attrs["r:id"]);
      }
      default:
        return kids(n).map(inline).join("");
    }
  };

  const lines: string[] = [];
  const block = (n: XmlNode) => {
    if (n.name === "w:p") {
      const text = (prefix(n) + kids(n).map(inline).join(""))
        .replace(/\u2060(?=\$)/g, " ")
        .replace(/\u2060/g, "")
        .replace(/[ \u00a0]+/g, " ")
        .replace(/ *\n */g, "\n");
      lines.push(...text.split("\n").map((l) => l.trimEnd()));
      // Word papers often put a blank line between questions; an empty paragraph keeps that.
      if (!text.trim()) lines.push("");
    } else if (n.name === "w:tbl") {
      for (const row of kids(n, "w:tr")) for (const cell of kids(row, "w:tc")) for (const c of kids(cell)) block(c);
      lines.push("");
    } else if (n.name === "w:sdt") kids(kid(n, "w:sdtContent") ?? n).forEach(block);
    else kids(n).forEach(block);
  };
  const body = find(parseXml(documentXml), "w:body")[0];
  if (body) kids(body).forEach(block);

  return { text: lines.join("\n").replace(/\n{3,}/g, "\n\n").trim(), images, equations, skippedPictures };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const run = (t: string, bold = false) => `<w:r>${bold ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
const mrun = (t: string) => `<m:r><m:t>${esc(t)}</m:t></m:r>`;
const frac = (a: string, b: string) => `<m:f><m:num>${mrun(a)}</m:num><m:den>${mrun(b)}</m:den></m:f>`;
const math = (inner: string) => `<m:oMath>${inner}</m:oMath>`;

/**
 * The Word template: the text template's questions as paragraphs, with the
 * maths in questions 5 and 6 as real Word equations, so teachers see that
 * Insert > Equation is all they need.
 */
export function questionPaperDocx(): Uint8Array {
  const WORD_MATHS: Record<string, string> = {
    "5. Solve for $x$: $2x + 3 = 11$": run("5. Solve for ") + math(mrun("x")) + run(": ") + math(mrun("2x+3=11")),
    "A. $x = 3$    B. $x = 4$    C. $x = 7$    D. $x = 8$": ["A", "B", "C", "D"].map((l, i) => run(`${i ? "\t" : ""}${l}. `) + math(mrun(`x=${[3, 4, 7, 8][i]}`))).join(""),
    "6. Simplify $\\frac{3}{4} + \\frac{1}{8}$. [2 marks]": run("6. Simplify ") + math(frac("3", "4") + mrun("+") + frac("1", "8")) + run(". [2 marks]"),
    "A. $\\frac{4}{12}$": run("A. ") + math(frac("4", "12")),
    "B. $\\frac{7}{8}$": run("B. ") + math(frac("7", "8")),
    "C. $\\frac{1}{2}$": run("C. ") + math(frac("1", "2")),
  };
  const intro = [
    "Type each question as below: a number, the question, lettered options, then Answer and, if you like, Marks and Type.",
    "Put maths in with Insert > Equation, as in questions 5 and 6. Pictures can be pasted into a question or an option.",
  ];
  const paragraphs = [
    `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr>${run("Question paper", true)}</w:p>`,
    ...intro.map((t) => `<w:p>${run(t)}</w:p>`),
    "<w:p/>",
    ...PAPER_TEMPLATE.trim()
      .split("\n")
      .map((l) => `<w:p>${WORD_MATHS[l] ?? (l ? run(l, /^\d+\./.test(l)) : "")}</w:p>`),
  ];
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${paragraphs.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zipSync({
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    ),
    "word/document.xml": strToU8(document),
  });
}
