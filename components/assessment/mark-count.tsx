"use client";

import { writtenComments } from "@/lib/document-marks";
import type { Submission } from "@/lib/types";

/** How much the teacher has marked on the document. */
export function MarkCount({ marks }: { marks: Submission["marks"] }) {
  if (!marks?.length) return <span className="text-xs text-muted-foreground">No marks on the document yet.</span>;
  const written = writtenComments(marks);
  return (
    <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
      <span>
        Comments: <span className="font-medium text-foreground tabular-nums">{written}</span>
      </span>
      <span>
        Ticks and crosses: <span className="font-medium text-foreground tabular-nums">{marks.filter((m) => m.kind !== "comment").length}</span>
      </span>
    </span>
  );
}
