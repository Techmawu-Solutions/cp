"use client";

import { InlineUsername } from "@/components/common/student-name";
import type { ForumAuthor } from "@/lib/sources/forums";
import type { ID } from "@/lib/types";

/** A forum post's author's username: the server sends it; the demo looks it up. */
export function AuthorUsername({ author, schoolId }: { author: ForumAuthor; schoolId: ID | null }) {
  if (author.username) return <span className="tabular-nums text-[11px] text-muted-foreground"> · {author.username}</span>;
  return <InlineUsername userId={author.id} schoolId={schoolId} />;
}
