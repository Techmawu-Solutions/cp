import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

interface Point {
  x: number;
  y: number;
}

/**
 * Zoom for the document viewer: two fingers, Ctrl and the mouse wheel (or a trackpad pinch), and buttons.
 * The browser's own pinch would enlarge the whole page, toolbar and all, and doesn't always work in an
 * installed app. What was under the fingers stays under them. `area` is what grows, inside `scroller`.
 */
export function useZoom({ min = 1, max = 4 }: { min?: number; max?: number } = {}) {
  const scroller = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const now = useRef(1);

  const put = useCallback((next: number) => {
    now.current = next;
    setZoom(next);
  }, []);

  /** Zooms so that the spot at `from` (the middle, unless given) ends up at `to`. */
  const zoomTo = useCallback(
    (wanted: number, from?: Point, to?: Point) => {
      const next = Math.min(max, Math.max(min, Math.round(wanted * 100) / 100));
      const el = scroller.current;
      const box = area.current;
      if (!el || !box) return put(next);
      const view = el.getBoundingClientRect();
      const spot = from ?? { x: view.left + el.clientWidth / 2, y: view.top + el.clientHeight / 2 };
      const end = to ?? spot;
      // The gaps between a PDF's pages don't grow, so the page itself is followed.
      const page = [...box.querySelectorAll("[data-page]")].find((p) => {
        const r = p.getBoundingClientRect();
        return r.top <= spot.y && r.bottom >= spot.y;
      });
      const kept = page ?? box;
      const before = kept.getBoundingClientRect();
      flushSync(() => put(next));
      const after = kept.getBoundingClientRect();
      el.scrollBy(after.left + ((spot.x - before.left) / (before.width || 1)) * after.width - end.x, after.top + ((spot.y - before.top) / (before.height || 1)) * after.height - end.y);
    },
    [min, max, put],
  );

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let pinch: { from: Point; to: Point; apart: number; zoom: number; grow: number; left: number; top: number } | null = null;
    const between = ([a, b]: TouchList) => ({ x: (a!.clientX + b!.clientX) / 2, y: (a!.clientY + b!.clientY) / 2, apart: Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY) });

    const start = (e: TouchEvent) => {
      const box = area.current;
      if (e.touches.length !== 2 || !box || pinch) return;
      const { x, y, apart } = between(e.touches);
      const r = box.getBoundingClientRect();
      pinch = { from: { x, y }, to: { x, y }, apart: Math.max(1, apart), zoom: now.current, grow: 1, left: el.scrollLeft, top: el.scrollTop };
      box.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
    };
    // Only stretched while the fingers move, which even a slow phone can do; laid out once they lift.
    const move = (e: TouchEvent) => {
      const box = area.current;
      if (!pinch || !box || e.touches.length < 2) return;
      if (e.cancelable) e.preventDefault();
      const { x, y, apart } = between(e.touches);
      pinch.to = { x, y };
      pinch.grow = Math.min(max, Math.max(min, (pinch.zoom * apart) / pinch.apart)) / pinch.zoom;
      box.style.transform = `translate(${x - pinch.from.x + el.scrollLeft - pinch.left}px, ${y - pinch.from.y + el.scrollTop - pinch.top}px) scale(${pinch.grow})`;
    };
    const end = (e: TouchEvent) => {
      if (!pinch || e.touches.length > 1) return;
      const { zoom: was, grow, from, to, left, top } = pinch;
      pinch = null;
      if (area.current) area.current.style.transform = area.current.style.transformOrigin = "";
      el.scrollTo(left, top);
      zoomTo(was * grow, from, to);
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomTo(now.current * Math.exp(-Math.max(-25, Math.min(25, e.deltaY)) / 100), { x: e.clientX, y: e.clientY });
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
      el.removeEventListener("wheel", wheel);
    };
  }, [min, max, zoomTo]);

  return { scroller, area, zoom, zoomTo, resetZoom: useCallback(() => put(1), [put]) };
}
