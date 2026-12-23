"use client";

import { Compass, Home } from "lucide-react";
import { LinkButton } from "@/components/common/link-button";

/** An address that leads nowhere: say so, and offer the way home. */
export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-6 py-16">
      <div className="max-w-md text-center">
        <Compass className="mx-auto size-10 text-muted-foreground" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-muted-foreground">The link may be old, or the address mistyped.</p>
        <div className="mt-6 flex justify-center">
          <LinkButton href="/">
            <Home /> Home
          </LinkButton>
        </div>
      </div>
    </main>
  );
}
