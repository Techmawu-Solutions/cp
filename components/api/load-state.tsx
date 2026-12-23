"use client";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/common/loading";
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
  return <PageSkeleton />;
}
