"use client";

import type { ComponentProps } from "react";
import dynamic from "next/dynamic";
import { InlineLoading } from "@/components/common/loading";
import { keepTrying } from "@/lib/keep-trying";
import type * as Loaded from "@/components/common/rich-text-editor-loaded";

const Editor = dynamic(() => keepTrying(() => import("@/components/common/rich-text-editor-loaded")).then((m) => m.RichTextEditor), {
  ssr: false,
  loading: () => <InlineLoading className="rounded-lg border border-input py-10" />,
});

/**
 * The text box with Word-style formatting. Its code is large, and most pages
 * that could open one never do, so it is downloaded only once a box is on the
 * page. The box's place is kept meanwhile.
 */
export function RichTextEditor(props: ComponentProps<typeof Loaded.RichTextEditor>) {
  return (
    <div style={{ minHeight: `calc(${props.minHeight ?? "12rem"} + 2.75rem)` }}>
      <Editor {...props} />
    </div>
  );
}
