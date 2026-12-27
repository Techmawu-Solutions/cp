"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useIsFetching } from "@tanstack/react-query";

/**
 * A thin bar across the top of the window while the next page opens, or
 * while a page fetches its data for the first time (refreshes and polling
 * don't count, nor does a request that already failed or one marked `quiet`
 * because the page is ready without it). It waits a moment before showing, so quick loads stay quiet.
 */
const noop = () => () => {};

export function RouteProgress() {
  // Nothing until the page has hydrated: the server never draws the bar, so the first render mustn't either.
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [navigating, setNavigating] = useState(false);
  // Arriving on the new page ends the wait.
  const here = `${pathname}?${search}`;
  const [seen, setSeen] = useState(here);
  if (seen !== here) {
    setSeen(here);
    setNavigating(false);
  }
  const firstLoads = useIsFetching({ predicate: (q) => q.state.data === undefined && q.state.errorUpdateCount === 0 && !q.meta?.quiet });

  useEffect(() => {
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    // Captured on the way down: Next's links cancel the click's default before it would bubble up here.
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const to = new URL(a.href, window.location.href);
      if (to.origin !== window.location.origin || (to.pathname === window.location.pathname && to.search === window.location.search)) return;
      setNavigating(true);
      // A link that never lands (a redirect back here) mustn't leave the bar running.
      clearTimeout(giveUp);
      giveUp = setTimeout(() => setNavigating(false), 10_000);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimeout(giveUp);
    };
  }, []);

  if (!hydrated || (!navigating && firstLoads === 0)) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 overflow-hidden bg-primary/15 animate-appear-late print:hidden" role="progressbar" aria-label="Loading">
      <div className="h-full w-1/3 bg-primary animate-indeterminate" />
    </div>
  );
}
