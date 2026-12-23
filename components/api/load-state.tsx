"use client";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { LoadState } from "@/lib/sources/load";
import { errorText } from "@/lib/errors";

/** A page while the server answers, or when it couldn't. The demo data is always there, so it never shows this. */
export function PageLoading({ state }: { state: LoadState }) {
  if (state.error)
    return (
      <EmptyState
        title="This page couldn't be loaded"
        description={errorText(state.error, "Try again in a moment.")}
        action={
          <Button variant="outline" onClick={state.retry}>
            Try again
          </Button>
        }
      />
    );
  return (
    <div className="space-y-4" role="status" aria-label="Loading">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
