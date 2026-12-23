"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

const FIRST = 8;

/**
 * Students per subject, most first, as a ranked list a coordinator can read at a
 * glance: the name in full, the count and a bar. Subjects nobody has taken yet are
 * counted in one line rather than listed.
 */
export function SubjectEnrolments({ rows }: { rows: { label: string; students: number }[] }) {
  const [all, setAll] = useState(false);
  const taken = rows.filter((r) => r.students > 0).sort((a, b) => b.students - a.students || a.label.localeCompare(b.label));
  const empty = rows.length - taken.length;
  const top = taken[0]?.students ?? 0;
  const shown = all ? taken : taken.slice(0, FIRST);
  if (taken.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">No students in any subject yet.</p>;
  return (
    <div className="space-y-3">
      <ol className="space-y-2.5">
        {shown.map((r, i) => (
          <li key={r.label} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
            <span className="text-xs text-muted-foreground tabular-nums">{i + 1}</span>
            <span className="truncate font-medium" data-no-translate title={r.label}>
              {r.label}
            </span>
            <span className="text-right tabular-nums">{r.students === 1 ? "1 student" : `${r.students} students`}</span>
            <span className="col-start-2 col-end-4 h-1.5 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(4, Math.round((r.students / top) * 100))}%` }} />
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground">
        <span>{empty === 0 ? `${taken.length} subjects` : empty === 1 ? `${taken.length} subjects · 1 has no students yet` : `${taken.length} subjects · ${empty} have no students yet`}</span>
        {taken.length > FIRST && (
          <Button variant="ghost" size="sm" onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `Show all ${taken.length}`}
          </Button>
        )}
      </div>
    </div>
  );
}
