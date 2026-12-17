"use client";

import { Hourglass } from "lucide-react";
import { LinkButton } from "@/components/common/link-button";

/**
 * In API mode, every page that hasn't moved to the platform's server yet
 * shows this instead of the demo data, so a real account never sees or
 * changes demo records (cpback BACKEND_PLAN.md section 17).
 */
export function NotOnServer({ home, name }: { home?: string; name?: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-muted">
        <Hourglass className="size-7 text-muted-foreground" />
      </div>
      <h1 className="text-xl font-semibold">This part isn&apos;t open yet</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {name ? `You're signed in as ${name}. ` : ""}Katon360 Classroom is opening its sections one at a time, and this one will be ready soon.
      </p>
      {home && (
        <LinkButton href={home} className="mt-6">
          Go to what&apos;s ready
        </LinkButton>
      )}
    </div>
  );
}

/** The same notice on a page of its own, for the areas outside the app's frame (classroom, course player, Vacation Classes, sign-in slips). */
export function NotOnServerPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <NotOnServer home="/" />
    </div>
  );
}
