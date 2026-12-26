/*
 * On the morning many schools upload their files together, the server checks a
 * few large files at a time and writes the imports in turn (cpback
 * TakeTurnsImporting). The page waits its turn instead of showing an error.
 */

/** How long a file keeps asking for its turn to be checked. */
export const TURN_WAIT_MS = 5 * 60_000;

/** How long to follow an import that is waiting its turn to be written. */
export const IMPORT_QUEUE_WAIT_MS = 3 * 60 * 60_000;

/** An import that hasn't started after this is waiting for others. */
const WAITING_AFTER_MS = 5_000;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const of = (e: unknown) => (e ?? {}) as { code?: unknown; status?: unknown };

/** Asks again, at spread-out moments, while the server says others are uploading. */
export async function inTurn<T>(send: () => Promise<T>, { wait = sleep, now = Date.now }: { wait?: (ms: number) => Promise<void>; now?: () => number } = {}): Promise<T> {
  const began = now();
  for (;;) {
    try {
      return await send();
    } catch (e) {
      if (of(e).code !== "IMPORTS_BUSY" || now() - began > TURN_WAIT_MS) throw e;
    }
    await wait(2000 + Math.random() * 3000);
  }
}

/** A lost connection or a busy moment doesn't end the wait; a refusal does. */
export function passingProblem(e: unknown): boolean {
  const { status } = of(e);
  return status === 0 || status === 429 || (typeof status === "number" && status >= 500);
}

export const waitsForOthers = (status: string, waitedMs: number) => status === "queued" && waitedMs > WAITING_AFTER_MS;
