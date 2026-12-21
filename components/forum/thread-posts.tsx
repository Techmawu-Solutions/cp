"use client";

import type { ReactNode } from "react";

/** Opening post, then replies joined by a vertical line. */
export function ThreadPosts({ original, replies }: { original: ReactNode; replies: ReactNode[] }) {
  return (
    <div>
      {original}
      {replies.length > 0 && (
        <ol className="relative mt-1 ml-5 space-y-3 border-l-2 border-border py-3 pl-6">
          {replies.map((reply, i) => (
            <li key={i} className="relative">
              <span className="absolute top-6 -left-6 h-0.5 w-6 bg-border" aria-hidden />
              {reply}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
