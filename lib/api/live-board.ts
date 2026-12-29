"use client";

import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { boardCanvas, prepareBackgrounds } from "@/components/classroom/board-paint";
import { prepareBoardMath } from "@/components/classroom/board-math";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { toBoardPages, toServerPages, uploadBoardPicture } from "@/lib/api/flip-charts";
import { scope } from "@/lib/api/workspace";
import { pageHasContent } from "@/lib/board";
import { BoardKeeper, writerKey, type BoardSender } from "@/lib/live/board-keeper";
import { useScope } from "@/lib/session";
import { uid } from "@/lib/helpers";
import type { BoardPage, ID } from "@/lib/types";

/**
 * The running class's whiteboard on the server (spec section 32): kept while
 * the teacher writes, given back when they return in another tab or on another
 * device. When the class ends without them, the server saves it to the course.
 */

const STEP_EVERY = 5_000;

function writer(liveId: ID): string {
  const made = uid("tab");
  try {
    const had = sessionStorage.getItem(writerKey(liveId));
    if (had) return had;
    sessionStorage.setItem(writerKey(liveId), made);
  } catch {
    // Blocked storage: this tab goes by a new name after a reload, and is given the server's copy.
  }
  return made;
}

function sender(schoolId: ID, liveId: ID, by: string): BoardSender {
  const path = { params: { path: { live: liveId } } };
  return {
    put: async (order, change) => {
      const content = change && "page" in change ? (await toServerPages(schoolId, [change.page]))[0] : undefined;
      const pages = order.map((key) => {
        if (change && "page" in change && change.page.id === key && content) return { key, strokes: content.strokes, background: content.background };
        if (change && "picture" in change && change.key === key) return { key, image_file_id: change.picture };
        return { key };
      });
      return (await unwrap(api.PUT("/v1/live-classes/{live}/board", { headers: scope(schoolId), ...path, body: { writer: by, pages: pages as never } }))).data.missing;
    },
    picture: async (page) => {
      await Promise.all([prepareBoardMath(page.strokes), prepareBackgrounds([page.background], page.strokes)]);
      const canvas = boardCanvas(page.strokes, 1600, page.background);
      // Writing alone is small and sharp as PNG; photos and documents would be megabytes.
      const photo = !!page.background || page.strokes.some((s) => s.src);
      return uploadBoardPicture(schoolId, photo ? canvas.toDataURL("image/jpeg", 0.85) : canvas.toDataURL("image/png"));
    },
    hopeless: (e) => !(e instanceof ApiError) ? e instanceof Error && !(e instanceof TypeError) : e.status === 422 || e.status === 413,
    over: (e) => e instanceof ApiError && [403, 404, 409].includes(e.status),
  };
}

/** Keeps the host's board while `on`. Answers with what to call once the host's own save has it all. */
export function useLiveBoard({ liveId, on, pages, current, restore }: { liveId: ID; on: boolean; pages: BoardPage[]; current: string | undefined; restore: (kept: BoardPage[]) => void }) {
  const { schoolId } = useScope();
  const latest = useRef({ pages, current, restore });
  useEffect(() => {
    latest.current = { pages, current, restore };
  });
  const saved = useRef(false);
  // Outlives a dropped connection, so coming back doesn't send the whole board again.
  const kept = useRef<{ keeper: BoardKeeper; by: string; ready: boolean } | null>(null);

  useEffect(() => {
    if (!on || !schoolId) return;
    if (!kept.current) {
      const by = writer(liveId);
      kept.current = { keeper: new BoardKeeper(sender(schoolId, liveId, by)), by, ready: false };
    }
    const k = kept.current;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;

    /** What the server kept comes first: saving before reading it would put this screen's board over it. */
    const open = async () => {
      const had = (await unwrap(api.GET("/v1/live-classes/{live}/board", { headers: scope(schoolId), params: { path: { live: liveId } } }))).data;
      if (!alive) return;
      const mine = had?.writer === k.by && latest.current.pages.some(pageHasContent);
      if (had?.pages.length && !mine) {
        const pages = (await toBoardPages(had.pages)).map((p, i) => ({ ...p, id: had.pages[i]!.key }));
        if (!alive) return;
        k.keeper.know(pages);
        latest.current.restore(pages);
        toast.success("Your whiteboard is back", { description: "Everything you wrote earlier in this class is on it. Open the whiteboard to carry on." });
      }
      k.ready = true;
    };
    const step = async () => {
      try {
        if (!k.ready) await open();
        else if (!saved.current) await k.keeper.step(latest.current.pages, latest.current.current);
      } catch {
        // No connection: tried again in a moment.
      }
      if (alive) timer = setTimeout(() => void step(), STEP_EVERY);
    };
    const flush = () => {
      if (k.ready && !saved.current) void k.keeper.flush(latest.current.pages);
    };
    const hidden = () => document.visibilityState === "hidden" && flush();
    void step();
    document.addEventListener("visibilitychange", hidden);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hidden);
      // The class ended by itself, or the teacher left it: the server takes the last writing for a minute.
      flush();
    };
  }, [on, schoolId, liveId]);

  return useCallback(() => {
    saved.current = true;
  }, []);
}
