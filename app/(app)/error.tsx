"use client";

import { CrashPage } from "@/components/common/crash-page";

/** A page inside the app broke: the sidebar and top bar stay, the page says so plainly. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <CrashPage error={error} reset={reset} />;
}
