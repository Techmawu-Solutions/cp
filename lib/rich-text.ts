import { Node, nodeInputRule, type AnyExtension } from "@tiptap/core";
import { MarkdownManager } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { mathAt } from "@/lib/math-syntax";

/**
 * The text editor's document model (components/common/rich-text-editor.tsx).
 * What the editor saves is Markdown, the format lessons, descriptions,
 * announcements and forum posts are stored and shown in (RichText), so the
 * demo, the API, SCORM export and Katon AI Tutor all keep reading the same text.
 * Only formatting RichText can show is offered: no underline, code or rules.
 */

/** LaTeX maths kept whole, so Markdown escaping never touches it. */
export const MathNode = Node.create({
  name: "math",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return { latex: { default: "" }, display: { default: false } };
  },
  parseHTML() {
    return [{ tag: "span[data-math]", getAttrs: (el) => ({ latex: (el as HTMLElement).getAttribute("data-latex") ?? "", display: (el as HTMLElement).getAttribute("data-display") === "true" }) }];
  },
  renderHTML({ node }) {
    const latex = String(node.attrs.latex);
    return ["span", { "data-math": "", "data-latex": latex, "data-display": String(!!node.attrs.display) }, node.attrs.display ? `$$${latex}$$` : `$${latex}$`];
  },
  markdownTokenizer: {
    name: "math",
    level: "inline",
    start: (src: string) => {
      for (let i = 0; i < src.length; i++) {
        if ((src[i] === "$" || src[i] === "\\") && mathAt(src, i)) return i;
      }
      return -1;
    },
    tokenize: (src: string) => {
      const m = mathAt(src, 0);
      if (!m) return undefined;
      return { type: "math", raw: src.slice(0, m.end), latex: m.value, display: m.kind === "display" };
    },
  },
  parseMarkdown: (token) => ({ type: "math", attrs: { latex: String(token.latex ?? ""), display: !!token.display } }),
  renderMarkdown: (node) => (node.attrs?.display ? `$$${node.attrs.latex}$$` : `$${node.attrs?.latex ?? ""}$`),
  addInputRules() {
    // Typing $x^2$ turns it into an equation as the closing $ is typed.
    return [nodeInputRule({ find: /(?:^|\s)(\$([^\s$](?:[^$]*[^\s$\\])?)\$)$/, type: this.type, getAttributes: (match) => ({ latex: match[2], display: false }) })];
  },
});

export const richTextExtensions = (): AnyExtension[] => [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    underline: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    link: { openOnClick: false, autolink: true, protocols: ["mailto"], HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } },
  }),
  MathNode,
];

/** Markdown in, Markdown out, the way the editor would save it. Used by tests. */
export function roundTrip(markdown: string): string {
  const m = new MarkdownManager({ extensions: richTextExtensions() });
  return m.serialize(m.parse(markdown));
}
