"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Prints one thing on its own, not the page around it: `print(node)` puts the
 * node in a `.print-root` (globals.css hides everything else while printing),
 * waits for its pictures, opens the print dialog and takes it away after.
 * Render `portal` anywhere in the component.
 */
export function usePrintOnly(): [ReactNode, (node: ReactNode) => void] {
  const [content, setContent] = useState<ReactNode>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (content === null) return;
    let gone = false;
    const done = () => setContent(null);
    window.addEventListener("afterprint", done, { once: true });
    const pictures = [...(root.current?.querySelectorAll("img") ?? [])];
    void Promise.all(pictures.map((img) => img.decode().catch(() => undefined))).then(() => {
      if (!gone) window.print();
    });
    return () => {
      gone = true;
      window.removeEventListener("afterprint", done);
    };
  }, [content]);
  const portal =
    content !== null && typeof document !== "undefined"
      ? createPortal(
          <div ref={root} className="print-root">
            {content}
          </div>,
          document.body,
        )
      : null;
  return [portal, setContent];
}
