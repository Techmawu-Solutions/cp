"use client";

import { useEffect } from "react";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/common/link-button";

/**
 * What a page shows when it breaks: a plain sentence and a way on, never the
 * fault's own text. The details go to the browser console; the reference
 * (Next.js's digest) matches the server log when the fault was on the server.
 */
export function CrashPage({ error, reset }: { error: Error & { digest?: string }; reset?: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="grid min-h-[60vh] place-items-center px-6 py-16" role="alert">
      <div className="max-w-md text-center">
        <AlertTriangle className="mx-auto size-10 text-amber-500" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold">Something went wrong on this page</h1>
        <p className="mt-2 text-muted-foreground">It wasn&apos;t anything you did. Try again, and if it keeps happening, go back to your home page.</p>
        {error.digest && (
          <p className="mt-3 text-xs text-muted-foreground">
            Reference <code data-no-translate>{error.digest}</code>
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {reset && (
            <Button onClick={reset}>
              <RotateCcw /> Try again
            </Button>
          )}
          <LinkButton href="/" variant="outline">
            <Home /> Home
          </LinkButton>
        </div>
      </div>
    </div>
  );
}
