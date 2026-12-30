"use client";

import { useMemo, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

const CHANGED = "address-query";

function subscribe(onStoreChange: () => void) {
  window.addEventListener("popstate", onStoreChange);
  window.addEventListener(CHANGED, onStoreChange);
  return () => {
    window.removeEventListener("popstate", onStoreChange);
    window.removeEventListener(CHANGED, onStoreChange);
  };
}

/** Say that the code itself changed the address with history.replaceState. */
export const addressChanged = () => window.dispatchEvent(new Event(CHANGED));

/**
 * What comes after "?" in the address, or null until the page's code is running.
 * Next's useSearchParams leaves everything around it out of the page the server
 * sends, so on a weak line there is nothing to see until all the code arrives.
 * Use this one where the page can show something before the answer is known.
 */
export function useAddressQuery(): URLSearchParams | null {
  // Opening another page draws this again, and so reads the new address.
  usePathname();
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => null);
  return useMemo(() => (search === null ? null : new URLSearchParams(search)), [search]);
}
