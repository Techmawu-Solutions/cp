/**
 * Word documents (.docx) for question import: a small XML reader, and Word's
 * own equations (Office Math, "OMML", what Insert > Equation makes) turned
 * into LaTeX, so a paper typed in Word keeps its maths (spec section 27.6).
 * Pure functions, no DOM, so they run in tests as well as the browser.
 */

export interface XmlNode {
  name: string;
  attrs: Record<string, string>;
  children: (XmlNode | string)[];
}

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

export const decodeXml = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? m;
  });

/** Parses well-formed XML (a .docx part) into a tree; whitespace-only text between tags is dropped. */
export function parseXml(xml: string): XmlNode {
  const root: XmlNode = { name: "#root", attrs: {}, children: [] };
  const stack: XmlNode[] = [root];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const top = stack[stack.length - 1]!;
    if (m[1] !== undefined) top.children.push(m[1]);
    else if (m[3]) {
      if (m[2]) {
        if (stack.length > 1) stack.pop();
        continue;
      }
      const attrs: Record<string, string> = {};
      for (const a of (m[4] ?? "").matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]!] = decodeXml(a[2] ?? a[3] ?? "");
      const node: XmlNode = { name: m[3], attrs, children: [] };
      top.children.push(node);
      if (!m[5]) stack.push(node);
    } else if (m[6] !== undefined && m[6].trim() !== "") top.children.push(decodeXml(m[6]));
    else if (m[6] !== undefined && top.name === "w:t") top.children.push(m[6]);
  }
  return root;
}

export const kids = (n: XmlNode, name?: string) => n.children.filter((c): c is XmlNode => typeof c !== "string" && (!name || c.name === name));
export const kid = (n: XmlNode | undefined, name: string) => (n ? kids(n, name)[0] : undefined);
/** Every descendant with this name, in document order. */
export function find(n: XmlNode, name: string, out: XmlNode[] = []): XmlNode[] {
  for (const c of kids(n)) {
    if (c.name === name) out.push(c);
    find(c, name, out);
  }
  return out;
}
export const textOf = (n: XmlNode): string => n.children.map((c) => (typeof c === "string" ? c : textOf(c))).join("");
/** The `m:val` (or `w:val`) of a property like `<m:chr m:val="∑"/>`. */
const val = (n: XmlNode | undefined, prop: string) => {
  const p = kid(n, prop);
  return p ? (p.attrs["m:val"] ?? p.attrs["w:val"]) : undefined;
};

/** Unicode maths symbols Word types, as LaTeX. */
const SYMBOLS: Record<string, string> = {
  "×": "\\times ", "÷": "\\div ", "±": "\\pm ", "∓": "\\mp ", "·": "\\cdot ", "⋅": "\\cdot ", "∗": "\\ast ",
  "≤": "\\le ", "≥": "\\ge ", "≠": "\\neq ", "≈": "\\approx ", "≡": "\\equiv ", "∝": "\\propto ", "∼": "\\sim ", "≅": "\\cong ",
  "→": "\\to ", "←": "\\leftarrow ", "↔": "\\leftrightarrow ", "⇒": "\\Rightarrow ", "⇐": "\\Leftarrow ", "⇔": "\\Leftrightarrow ", "⇌": "\\rightleftharpoons ",
  "∞": "\\infty ", "∂": "\\partial ", "∇": "\\nabla ", "∆": "\\Delta ", "°": "^{\\circ}", "′": "'", "″": "''",
  "∈": "\\in ", "∉": "\\notin ", "⊂": "\\subset ", "⊆": "\\subseteq ", "⊃": "\\supset ", "⊇": "\\supseteq ", "∪": "\\cup ", "∩": "\\cap ", "∅": "\\emptyset ", "∀": "\\forall ", "∃": "\\exists ", "¬": "\\neg ", "∧": "\\wedge ", "∨": "\\vee ",
  "ℝ": "\\mathbb{R}", "ℕ": "\\mathbb{N}", "ℤ": "\\mathbb{Z}", "ℚ": "\\mathbb{Q}", "ℂ": "\\mathbb{C}",
  "∠": "\\angle ", "⊥": "\\perp ", "∥": "\\parallel ", "△": "\\triangle ", "…": "\\ldots ", "⋯": "\\cdots ", "∴": "\\therefore ", "∵": "\\because ",
  "α": "\\alpha ", "β": "\\beta ", "γ": "\\gamma ", "δ": "\\delta ", "ε": "\\varepsilon ", "ϵ": "\\epsilon ", "ζ": "\\zeta ", "η": "\\eta ", "θ": "\\theta ", "ϑ": "\\vartheta ", "ι": "\\iota ", "κ": "\\kappa ", "λ": "\\lambda ", "μ": "\\mu ", "ν": "\\nu ", "ξ": "\\xi ", "π": "\\pi ", "ρ": "\\rho ", "σ": "\\sigma ", "τ": "\\tau ", "υ": "\\upsilon ", "φ": "\\phi ", "ϕ": "\\phi ", "χ": "\\chi ", "ψ": "\\psi ", "ω": "\\omega ",
  "Γ": "\\Gamma ", "Δ": "\\Delta ", "Θ": "\\Theta ", "Λ": "\\Lambda ", "Ξ": "\\Xi ", "Π": "\\Pi ", "Σ": "\\Sigma ", "Φ": "\\Phi ", "Ψ": "\\Psi ", "Ω": "\\Omega ",
  "−": "-", "\u2061": "", "\u2062": "", "\u2063": "", "\u200b": "",
};
const ESCAPE: Record<string, string> = { "#": "\\#", $: "\\$", "%": "\\%", "&": "\\&", _: "\\_", "{": "\\{", "}": "\\}", "~": "\\sim ", "\\": "\\backslash ", "^": "\\hat{}" };
const FUNCTIONS = ["arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "sin", "cos", "tan", "cot", "sec", "csc", "log", "ln", "lg", "exp", "lim", "max", "min", "sup", "inf", "det", "deg", "gcd", "mod"];

/** Text inside an equation: symbols as LaTeX, special characters escaped, sin/cos/log… upright. */
function mathText(t: string): string {
  let out = "";
  for (const ch of t) out += SYMBOLS[ch] ?? ESCAPE[ch] ?? ch;
  return out.replace(new RegExp(`(?<![\\\\a-zA-Z])(${FUNCTIONS.join("|")})(?![a-zA-Z])`, "g"), "\\$1 ");
}

const DELIMS: Record<string, string> = { "(": "(", ")": ")", "[": "[", "]": "]", "{": "\\{", "}": "\\}", "|": "|", "‖": "\\|", "⟨": "\\langle", "⟩": "\\rangle", "〈": "\\langle", "〉": "\\rangle", "⌊": "\\lfloor", "⌋": "\\rfloor", "⌈": "\\lceil", "⌉": "\\rceil", "": "." };
const NARY: Record<string, string> = { "∑": "\\sum", "∏": "\\prod", "∐": "\\coprod", "∫": "\\int", "∬": "\\iint", "∭": "\\iiint", "∮": "\\oint", "⋃": "\\bigcup", "⋂": "\\bigcap", "⋁": "\\bigvee", "⋀": "\\bigwedge" };
const ACCENTS: Record<string, string> = { "\u0302": "\\hat", "^": "\\hat", "\u0303": "\\tilde", "~": "\\tilde", "\u0304": "\\bar", "\u0305": "\\overline", "¯": "\\bar", "\u20d7": "\\vec", "\u20d6": "\\overleftarrow", "\u0307": "\\dot", "\u0308": "\\ddot", "\u030c": "\\check", "\u0301": "\\acute", "\u0300": "\\grave", "\u0306": "\\breve" };

const g = (s: string) => `{${s}}`;
/** The LaTeX of an element's argument (`m:e`, `m:num`, …), or "" when it is absent. */
const arg = (n: XmlNode | undefined, name: string) => {
  const a = kid(n, name);
  return a ? ommlToLatex(a).trim() : "";
};

/** Converts an OMML element (`m:oMath`, or any part of one) to LaTeX. Unknown elements keep their content. */
export function ommlToLatex(n: XmlNode): string {
  switch (n.name) {
    case "m:r": {
      const t = kids(n, "m:t").map(textOf).join("") || kids(n, "w:t").map(textOf).join("");
      // Plain (non-maths) text in an equation, like "if" or "cm", stays upright.
      if (kid(kid(n, "m:rPr"), "m:nor") && /[a-z]{2,}/i.test(t)) return `\\text{${t.replace(/[{}\\]/g, "")}}`;
      return mathText(t);
    }
    case "m:f": {
      const num = arg(n, "m:num");
      const den = arg(n, "m:den");
      const type = val(kid(n, "m:fPr"), "m:type");
      if (type === "lin") return `${g(num)}/${g(den)}`;
      if (type === "noBar") return `\\genfrac{}{}{0pt}{}${g(num)}${g(den)}`;
      return `\\frac${g(num)}${g(den)}`;
    }
    case "m:sSup":
      return `${g(arg(n, "m:e"))}^${g(arg(n, "m:sup"))}`;
    case "m:sSub":
      return `${g(arg(n, "m:e"))}_${g(arg(n, "m:sub"))}`;
    case "m:sSubSup":
      return `${g(arg(n, "m:e"))}_${g(arg(n, "m:sub"))}^${g(arg(n, "m:sup"))}`;
    case "m:sPre":
      return `{}_${g(arg(n, "m:sub"))}^${g(arg(n, "m:sup"))}${g(arg(n, "m:e"))}`;
    case "m:rad": {
      const deg = arg(n, "m:deg");
      const hide = val(kid(n, "m:radPr"), "m:degHide");
      return deg && hide !== "1" && hide !== "on" && hide !== "true" ? `\\sqrt[${deg}]${g(arg(n, "m:e"))}` : `\\sqrt${g(arg(n, "m:e"))}`;
    }
    case "m:d": {
      const pr = kid(n, "m:dPr");
      const open = val(pr, "m:begChr") ?? "(";
      const close = val(pr, "m:endChr") ?? ")";
      const sep = val(pr, "m:sepChr") ?? "|";
      const parts = kids(n, "m:e").map((e) => ommlToLatex(e).trim());
      const sepTex = sep === "|" ? " \\mid " : ` ${mathText(sep)} `;
      return "\\left" + (DELIMS[open] ?? mathText(open)) + " " + parts.join(parts.length > 1 && sep === "," ? ", " : sepTex) + " \\right" + (DELIMS[close] ?? mathText(close));
    }
    case "m:nary": {
      const pr = kid(n, "m:naryPr");
      const chr = val(pr, "m:chr") ?? "∫";
      const op = NARY[chr] ?? mathText(chr);
      const sub = val(pr, "m:subHide") === "1" || val(pr, "m:subHide") === "on" ? "" : arg(n, "m:sub");
      const sup = val(pr, "m:supHide") === "1" || val(pr, "m:supHide") === "on" ? "" : arg(n, "m:sup");
      return `${op}${sub ? `_${g(sub)}` : ""}${sup ? `^${g(sup)}` : ""} ${arg(n, "m:e")}`;
    }
    case "m:acc": {
      const chr = val(kid(n, "m:accPr"), "m:chr") ?? "\u0302";
      return `${ACCENTS[chr] ?? "\\hat"}${g(arg(n, "m:e"))}`;
    }
    case "m:bar":
      return `${val(kid(n, "m:barPr"), "m:pos") === "top" ? "\\overline" : "\\underline"}${g(arg(n, "m:e"))}`;
    case "m:groupChr": {
      const pr = kid(n, "m:groupChrPr");
      const top = val(pr, "m:pos") === "top" || val(pr, "m:chr") === "⏞";
      return `${top ? "\\overbrace" : "\\underbrace"}${g(arg(n, "m:e"))}`;
    }
    case "m:limLow": {
      const e = arg(n, "m:e");
      const lim = arg(n, "m:lim");
      return /^\\(lim|max|min|sup|inf)\s*$/.test(e) ? `${e.trim()}_${g(lim)}` : `\\underset${g(lim)}${g(e)}`;
    }
    case "m:limUpp":
      return `\\overset${g(arg(n, "m:lim"))}${g(arg(n, "m:e"))}`;
    case "m:func": {
      const name = arg(n, "m:fName");
      return `${/^\\[a-z]+\s*$/.test(name) || /[_^]/.test(name) ? name.trim() : `\\operatorname${g(name)}`} ${arg(n, "m:e")}`;
    }
    case "m:m":
      return (
        "\\begin{matrix} " +
        kids(n, "m:mr")
          .map((r) => kids(r, "m:e").map((e) => ommlToLatex(e).trim()).join(" & "))
          .join(" \\\\ ") +
        " \\end{matrix}"
      );
    case "m:eqArr":
      return (
        "\\begin{gathered} " +
        kids(n, "m:e")
          .map((e) => ommlToLatex(e).trim())
          .join(" \\\\ ") +
        " \\end{gathered}"
      );
    case "m:borderBox":
      return `\\boxed${g(arg(n, "m:e"))}`;
    // Properties carry no content of their own.
    case "m:rPr":
    case "w:rPr":
    case "m:ctrlPr":
    case "m:oMathParaPr":
      return "";
    default:
      return kids(n)
        .map(ommlToLatex)
        .join("")
        .replace(/\s{2,}/g, " ");
  }
}
