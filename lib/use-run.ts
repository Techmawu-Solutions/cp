"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/client";
import { Refused } from "@/lib/sources/load";

/** What a refusal says: the reason for the first field when there is one, otherwise the general message. */
export const refusalText = (e: ApiError | Refused) => (e instanceof ApiError && Object.values(e.fieldErrors())[0]) || e.message;

/**
 * Runs a change one at a time. On the demo data it finishes at once; on the
 * server it waits for the answer, and a refusal shows as a message. Answers
 * whether the change went through, so a dialog closes only when it did.
 */
export function useRun(): [busy: boolean, run: (work: () => unknown) => Promise<boolean>] {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = useCallback(async (work: () => unknown) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    try {
      await work();
      return true;
    } catch (e) {
      if (!(e instanceof ApiError || e instanceof Refused)) throw e;
      toast.error(refusalText(e));
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return [busy, run];
}
