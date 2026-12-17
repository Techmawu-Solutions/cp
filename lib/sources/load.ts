/**
 * Where a page's records come from. Each file in this folder has two versions
 * of one hook with the same answer: the in-browser demo's and the server's.
 * The page picks neither; the choice is made once, at build time.
 */
export interface LoadState {
  pending: boolean;
  error: Error | null;
  retry: () => void;
}

/** The demo's records are already in the browser. */
export const READY: LoadState = { pending: false, error: null, retry: () => {} };

/** A change the demo turns down, with the reason to show. The server's refusals are ApiErrors. */
export class Refused extends Error {}

interface Query {
  isPending: boolean;
  data: unknown;
  error: Error | null;
  refetch: () => unknown;
}

/** The state of the queries a page can't do without. Records already shown stay while they're read again, even if that fails. */
export function loadState(enabled: boolean, ...queries: Query[]): LoadState {
  const failed = queries.filter((q) => q.error && q.data === undefined);
  return {
    pending: enabled && !failed.length && queries.some((q) => q.isPending),
    error: failed[0]?.error ?? null,
    retry: () => failed.forEach((q) => void q.refetch()),
  };
}
