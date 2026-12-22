"use client";

import { useState } from "react";
import { Sigma } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MathDialog } from "@/components/classroom/math-dialog";
import { mathAt } from "@/lib/math-syntax";

/** Replaces part of a React-controlled input/textarea, fires onChange and puts the cursor after it. */
function replaceIn(el: HTMLInputElement | HTMLTextAreaElement, from: number, to: number, text: string) {
  const next = el.value.slice(0, from) + text + el.value.slice(to);
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, next);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.focus();
  el.setSelectionRange(from + text.length, from + text.length);
}

/** The equation the cursor is in, with where it starts and ends in the text; null when it isn't in one. */
export function equationAt(text: string, cursor: number): { from: number; to: number; tex: string; display: boolean } | null {
  for (let i = 0; i < text.length; i++) {
    const m = mathAt(text, i);
    if (!m) continue;
    if (cursor >= i && cursor <= m.end) return { from: i, to: m.end, tex: m.value, display: m.kind === "display" };
    i = m.end - 1;
  }
  return null;
}

/**
 * "Equation" button for the question editor: the equation editor (where maths
 * is typed as it looks, like Word's) for whichever field of the question was
 * focused last. With the cursor in an equation already in the text, it opens
 * that equation to change it; otherwise the new one goes in at the cursor.
 */
export function MathToolbar({ target }: { target: () => HTMLInputElement | HTMLTextAreaElement | null }) {
  const [editing, setEditing] = useState<{ el: HTMLInputElement | HTMLTextAreaElement; from: number; to: number; tex: string; display: boolean } | null>(null);
  const open = () => {
    const el = target();
    if (!el) return;
    const from = el.selectionStart ?? el.value.length;
    const to = el.selectionEnd ?? from;
    const found = equationAt(el.value, from);
    setEditing(found ? { el, ...found } : { el, from, to, tex: "", display: false });
  };
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        title="Insert an equation, or change the one the cursor is in"
        // Keep the cursor where it is in the field being edited.
        onMouseDown={(e) => e.preventDefault()}
        onClick={open}
      >
        <Sigma /> Equation
      </Button>
      <MathDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        forText
        color="#111827"
        initial={editing?.tex ?? ""}
        note="It goes into the field you were typing in, and shows in the student preview below."
        onInsert={(tex) => {
          if (!editing) return;
          const d = editing.display ? "$$" : "$";
          // A new equation straight after a word gets a space, so it doesn't run into it.
          const gap = !editing.tex && editing.from > 0 && /\S/.test(editing.el.value[editing.from - 1]!) ? " " : "";
          replaceIn(editing.el, editing.from, editing.to, `${gap}${d}${tex}${d}`);
        }}
      />
    </>
  );
}
