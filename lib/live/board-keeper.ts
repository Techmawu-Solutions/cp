import { pageHasContent } from "@/lib/board";
import type { BoardPage, ID } from "@/lib/types";

/**
 * Keeps a running class's whiteboard on the server as the teacher writes (spec section 32), so a
 * closed browser or a lost connection doesn't lose it. It works in small steps: one changed page
 * at a time, then a picture of a page once its writing has settled, because the class's video needs
 * the connection more. Pages are never changed in place, so a page that is the same object as the
 * one last sent hasn't changed.
 */

/** A page being written on is sent this often at most. */
const PAGE_EVERY = 10_000;
/** A page's picture is drawn once nothing changed on it for this long, or this often while it keeps changing. */
const PICTURE_AFTER = 15_000;
const PICTURE_EVERY = 60_000;
/** What the server keeps for one class. */
const MAX_PAGES = 100;

/** Where a tab keeps the name it saves under. Gone when the tab's own copy of the board can't be trusted. */
export const writerKey = (liveId: ID) => `classroom-writer:${liveId}`;

export interface BoardSender {
  /** Every page's key in order, with what is new about one of them. Answers with the keys the server lacks. */
  put(order: string[], change?: { page: BoardPage } | { key: string; picture: ID }): Promise<string[]>;
  /** Draws the page and uploads the picture. */
  picture(page: BoardPage): Promise<ID>;
  /** Whether the server refused this for good (the page is too big), so sending it again is no use. */
  hopeless(error: unknown): boolean;
  /** Whether the server takes nothing more for this class. */
  over(error: unknown): boolean;
}

export class BoardKeeper {
  private sent = new Map<string, { page: BoardPage; at: number }>();
  private drawn = new Map<string, { page: BoardPage; at: number }>();
  private seen = new Map<string, number>();
  private refused = new Set<BoardPage>();
  private order = "";
  private busy = false;
  private closed = false;

  // Plain fields, not constructor parameter properties, so `node --test` can strip the types.
  private send: BoardSender;
  private now: () => number;

  constructor(send: BoardSender, now: () => number = () => performance.now()) {
    this.send = send;
    this.now = now;
  }

  /** Pages the server gave us: it has them already. */
  know(pages: BoardPage[]) {
    for (const page of pages) this.sent.set(page.id, { page, at: this.now() });
    this.order = pages.map((p) => p.id).join();
  }

  /** Sends the one thing that matters most, if anything is due. Answers whether it sent something. */
  async step(pages: BoardPage[], current?: string): Promise<boolean> {
    if (this.busy || this.closed) return false;
    this.busy = true;
    try {
      return await this.one(pages, current, false);
    } catch (e) {
      if (this.send.over(e)) this.closed = true;
      return false;
    } finally {
      this.busy = false;
    }
  }

  /** Sends everything the server doesn't have, now: the class ended, or its page is closing. */
  async flush(pages: BoardPage[]): Promise<void> {
    if (this.closed) return;
    try {
      // Every page and its picture, and once more for pages the server turned out to lack.
      for (let i = 0; i < MAX_PAGES * 4 && (await this.one(pages, undefined, true)); i++);
    } catch (e) {
      if (this.send.over(e)) this.closed = true;
    }
  }

  private async one(board: BoardPage[], current: string | undefined, everything: boolean): Promise<boolean> {
    const pages = board.filter(pageHasContent).slice(0, MAX_PAGES);
    const order = pages.map((p) => p.id);
    const now = this.now();
    for (const p of pages) if (!this.seen.has(p.id)) this.seen.set(p.id, now);

    const changed = pages.filter((p) => this.sent.get(p.id)?.page !== p && !this.refused.has(p) && (everything || now - (this.sent.get(p.id)?.at ?? -Infinity) >= PAGE_EVERY));
    // The page being written on first; documents nobody wrote on last.
    const next = changed.find((p) => p.id === current) ?? changed.find((p) => p.strokes.length) ?? changed[0];
    if (next) {
      try {
        const missing = await this.send.put(order, { page: next });
        this.sent.set(next.id, { page: next, at: this.now() });
        this.order = order.join();
        for (const key of missing) this.forget(key);
      } catch (e) {
        if (!this.send.hopeless(e)) throw e;
        this.refused.add(next);
      }
      return true;
    }

    // Pages moved or deleted.
    if (order.join() !== this.order && (order.length || this.order)) {
      const missing = await this.send.put(order);
      this.order = order.join();
      for (const key of missing) this.forget(key);
      return true;
    }

    // A document nobody wrote on is its own picture.
    const undrawn = pages.find((p) => {
      const sent = this.sent.get(p.id);
      if (!p.strokes.length || !sent || this.drawn.get(p.id)?.page === p || this.refused.has(p)) return false;
      const settled = sent.page === p && now - sent.at >= PICTURE_AFTER;
      return everything || settled || now - (this.drawn.get(p.id)?.at ?? this.seen.get(p.id)!) >= PICTURE_EVERY;
    });
    if (!undrawn) return false;
    try {
      const picture = await this.send.picture(undrawn);
      const missing = await this.send.put(order, { key: undrawn.id, picture });
      this.drawn.set(undrawn.id, { page: undrawn, at: this.now() });
      for (const key of missing) this.forget(key);
    } catch (e) {
      if (!this.send.hopeless(e)) throw e;
      this.drawn.set(undrawn.id, { page: undrawn, at: this.now() });
    }
    return true;
  }

  private forget(key: string) {
    this.sent.delete(key);
    this.drawn.delete(key);
  }
}

/**
 * The board to carry on with when the teacher comes back to a class: what the server kept, then
 * any pages only this screen has. Where both have a page, the server's stands.
 */
export function mergedBoard(kept: BoardPage[], here: BoardPage[]): BoardPage[] {
  const ids = new Set(kept.map((p) => p.id));
  return [...kept, ...here.filter((p) => pageHasContent(p) && !ids.has(p.id))];
}
