"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * Whether the page's code is running yet. False on the server and while the
 * browser still downloads the code, which takes seconds on a weak line: a form
 * already shown can be filled in then, but its button must wait for this.
 */
export function useReady(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}
