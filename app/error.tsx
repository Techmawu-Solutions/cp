"use client";

import { CrashPage } from "@/components/common/crash-page";

/** A page outside the app's frame broke (sign-in, the public Vacation Classes pages, the classroom). */
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="min-h-screen bg-background">
      <CrashPage error={error} reset={reset} />
    </main>
  );
}
