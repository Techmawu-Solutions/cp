"use client";

import { useEffect } from "react";
import { fontVariables } from "@/lib/fonts";
import "./globals.css";

/**
 * The whole app failed to start (the root layout itself broke). Nothing else
 * is loaded here, so this page stands alone, in plain words.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="en" className={fontVariables}>
      <body className="grid min-h-screen place-items-center bg-white px-6 font-sans text-slate-900">
        <div className="max-w-md text-center" role="alert">
          <h1 className="text-2xl font-semibold">Katon360 Classroom couldn&apos;t open</h1>
          <p className="mt-2 text-slate-600">It wasn&apos;t anything you did. Try again in a moment.</p>
          {error.digest && <p className="mt-3 text-xs text-slate-500">Reference {error.digest}</p>}
          <button type="button" onClick={reset} className="mt-6 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
