"use client";

import { useEffect, useState, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { Markdown } from "@tiptap/markdown";
import { Placeholder } from "@tiptap/extensions";
import katex from "katex";
import { Bold, Heading2, Heading3, Italic, Link2, List, ListOrdered, Quote, Redo2, Sigma, Strikethrough, Undo2 } from "lucide-react";
import { MathDialog } from "@/components/classroom/math-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MathNode, richTextExtensions } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

/** Equations show as they will on the page; double-click one to change it. */
const EditorMath = MathNode.extend({
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("span");
      dom.className = cn("rounded px-0.5 hover:bg-accent", node.attrs.display && "block py-1 text-center");
      dom.contentEditable = "false";
      dom.title = "Double-click to change the equation";
      dom.innerHTML = katex.renderToString(String(node.attrs.latex), { displayMode: !!node.attrs.display, throwOnError: false, strict: "ignore", trust: false, output: "html" });
      return { dom };
    };
  },
});

/**
 * A text box with Word-style formatting (as in lmsNew): bold, italic, struck
 * text, headings, lists, quotes, links and equations. It saves Markdown
 * (lib/rich-text.ts), which RichText shows. `minHeight` sets the writing area.
 */
export function RichTextEditor({
  id,
  value,
  onChange,
  placeholder,
  minHeight = "12rem",
  invalid,
  ariaLabel,
}: {
  id?: string;
  value: string;
  onChange: (markdown: string) => void;
  placeholder?: string;
  minHeight?: string;
  invalid?: boolean;
  ariaLabel?: string;
}) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("https://");
  const [math, setMath] = useState<{ latex: string; pos: number | null } | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [...richTextExtensions().filter((e) => e.name !== "math"), EditorMath, Markdown, Placeholder.configure({ placeholder: placeholder ?? "" })],
    content: value,
    contentType: "markdown",
    editorProps: {
      attributes: {
        ...(id ? { id } : {}),
        ...(ariaLabel ? { "aria-label": ariaLabel } : {}),
        role: "textbox",
        "aria-multiline": "true",
        class: "prose-lesson px-3 py-2 text-sm",
        style: "min-height: " + minHeight,
      },
      handleDoubleClickOn: (_view, pos, node) => {
        if (node.type.name !== "math") return false;
        setMath({ latex: String(node.attrs.latex), pos });
        return true;
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? "" : e.getMarkdown()),
  });

  // Another value from outside (a different lesson opened in the same dialog).
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const now = editor.isEmpty ? "" : editor.getMarkdown();
    if (value !== now) editor.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
  }, [value, editor]);

  const active = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            bold: e.isActive("bold"),
            italic: e.isActive("italic"),
            strike: e.isActive("strike"),
            h2: e.isActive("heading", { level: 2 }),
            h3: e.isActive("heading", { level: 3 }),
            bullets: e.isActive("bulletList"),
            numbers: e.isActive("orderedList"),
            quote: e.isActive("blockquote"),
            link: e.isActive("link"),
            undo: e.can().undo(),
            redo: e.can().redo(),
          }
        : null,
  });

  const applyLink = (e: Editor) => {
    const url = linkUrl.trim();
    if (url === "" || url === "https://") e.chain().focus().extendMarkRange("link").unsetLink().run();
    else e.chain().focus().extendMarkRange("link").setLink({ href: /^(https?:\/\/|mailto:|\/)/i.test(url) ? url : `https://${url}` }).run();
    setLinkOpen(false);
  };

  return (
    <div
      className={cn(
        "rich-editor rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
        invalid && "border-destructive ring-3 ring-destructive/20",
      )}
    >
      <div className="flex flex-wrap items-center gap-0.5 border-b bg-muted/40 px-1.5 py-1" role="toolbar" aria-label="Formatting">
        <Tool label="Bold" on={active?.bold} disabled={!editor} onClick={() => editor?.chain().focus().toggleBold().run()}>
          <Bold />
        </Tool>
        <Tool label="Italic" on={active?.italic} disabled={!editor} onClick={() => editor?.chain().focus().toggleItalic().run()}>
          <Italic />
        </Tool>
        <Tool label="Strikethrough" on={active?.strike} disabled={!editor} onClick={() => editor?.chain().focus().toggleStrike().run()}>
          <Strikethrough />
        </Tool>
        <Divider />
        <Tool label="Heading" on={active?.h2} disabled={!editor} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}>
          <Heading2 />
        </Tool>
        <Tool label="Subheading" on={active?.h3} disabled={!editor} onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}>
          <Heading3 />
        </Tool>
        <Divider />
        <Tool label="Bullet list" on={active?.bullets} disabled={!editor} onClick={() => editor?.chain().focus().toggleBulletList().run()}>
          <List />
        </Tool>
        <Tool label="Numbered list" on={active?.numbers} disabled={!editor} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>
          <ListOrdered />
        </Tool>
        <Tool label="Quote" on={active?.quote} disabled={!editor} onClick={() => editor?.chain().focus().toggleBlockquote().run()}>
          <Quote />
        </Tool>
        <Divider />
        <Tool
          label="Link"
          on={active?.link}
          disabled={!editor}
          onClick={() => {
            setLinkUrl((editor?.getAttributes("link").href as string | undefined) ?? "https://");
            setLinkOpen((o) => !o);
          }}
        >
          <Link2 />
        </Tool>
        <Tool label="Equation" disabled={!editor} onClick={() => setMath({ latex: "", pos: null })}>
          <Sigma />
        </Tool>
        <Divider />
        <Tool label="Undo" disabled={!active?.undo} onClick={() => editor?.chain().focus().undo().run()}>
          <Undo2 />
        </Tool>
        <Tool label="Redo" disabled={!active?.redo} onClick={() => editor?.chain().focus().redo().run()}>
          <Redo2 />
        </Tool>
      </div>
      {linkOpen && editor && (
        <div className="flex items-center gap-2 border-b bg-muted/40 px-2 py-1.5">
          <Input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink(editor);
              }
            }}
            placeholder="https://example.com"
            aria-label="Link address"
            className="h-8 flex-1"
            autoFocus
          />
          <Button type="button" size="sm" onClick={() => applyLink(editor)}>
            Apply
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setLinkOpen(false)}>
            Cancel
          </Button>
        </div>
      )}
      <EditorContent editor={editor} />
      <MathDialog
        open={!!math}
        forText
        initial={math?.latex ?? ""}
        color="#111827"
        onOpenChange={(o) => !o && setMath(null)}
        onInsert={(tex) => {
          if (!editor) return;
          const node = { type: "math", attrs: { latex: tex, display: false } };
          if (math?.pos != null) editor.chain().focus().insertContentAt({ from: math.pos, to: math.pos + 1 }, node).run();
          else editor.chain().focus().insertContent(node).run();
        }}
      />
    </div>
  );
}

function Tool({ label, on, disabled, onClick, children }: { label: string; on?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on ?? undefined}
      disabled={disabled}
      // Keeps the text selected while the button is pressed.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn("flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4", on && "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="mx-1 h-5 w-px bg-border" aria-hidden />;
}
