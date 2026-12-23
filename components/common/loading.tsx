"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** A thin bar that slides across while something loads (one flat colour; no gradients). */
export function LoadingBar({ className }: { className?: string }) {
  return (
    <div className={cn("h-1 w-full overflow-hidden rounded-full bg-primary/15", className)} aria-hidden>
      <div className="h-full w-1/4 rounded-full bg-primary animate-indeterminate" />
    </div>
  );
}

/** A small spinner with a word, for a part of a page (a card, a list) that is still loading. */
export function InlineLoading({ label = "Loading…", className }: { label?: string; className?: string }) {
  return (
    <p role="status" className={cn("flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground animate-appear-late", className)}>
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </p>
  );
}

/** After a while, a word that it is still coming, rather than a silent wait. */
function useSlow(ms = 10_000) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return slow;
}

/**
 * The shape of a page while it loads: its heading, a row of figures and a
 * table, so the page settles into place instead of jumping. It appears after
 * a moment, so a quick load shows nothing at all.
 */
export function PageSkeleton({ figures = true }: { figures?: boolean }) {
  const slow = useSlow();
  return (
    <div className="space-y-6 animate-appear-late" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="space-y-2.5">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      {figures && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-3 rounded-xl border bg-card p-4">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-7 w-16" />
            </div>
          ))}
        </div>
      )}
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center gap-3 border-b p-4">
          <Skeleton className="h-9 w-64 max-w-[60%]" />
          <Skeleton className="ml-auto h-9 w-24" />
        </div>
        {[72, 56, 64, 48, 60, 52].map((w, i) => (
          <div key={i} className="flex items-center gap-4 border-b px-4 py-3.5 last:border-b-0">
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <Skeleton className="h-4" style={{ width: `${w}%` }} />
            <Skeleton className="ml-auto h-4 w-16 shrink-0" />
          </div>
        ))}
      </div>
      {slow && <p className="text-center text-sm text-muted-foreground">This is taking longer than usual. Check your connection; the page fills in as soon as it can.</p>}
    </div>
  );
}
