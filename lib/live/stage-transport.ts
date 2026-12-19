"use client";

import type { LiveKitRoom, Sender } from "@/lib/live/use-livekit-room";

/**
 * Carries the class's main stage (spec section 32: the whiteboard, presenting,
 * a video played for everyone, breakout rooms) between everyone in a LiveKit
 * room, on the room's data channel.
 *
 * Pictures on the board (PDF pages, photos) are data URLs that can be hundreds
 * of kilobytes, and the teacher re-sends the stage with every page turn. So
 * each picture goes out once as its own message and the stage refers to it by
 * key; someone who joins late gets the pictures on screen when they say hello.
 */

export interface StageTransport {
  /** Sends a message to everyone (or to `to`); it reaches others in the order sent. */
  send(message: unknown, to?: string[]): void;
  /** Sends something that may be dropped, like the laser pointer. */
  sendLossy(message: unknown): void;
  /** Every message, with who sent it. Returns the way to stop listening. */
  listen(fn: (message: unknown, from: Sender) => void): () => void;
  /** Stops listening to the room. */
  close(): void;
}

const BIG = 4096;
const REF = "lkb:";

export function liveKitStageTransport(room: Pick<LiveKitRoom, "publish" | "listen">): StageTransport {
  // Pictures this browser has sent: data URL → key, and who has already had each.
  const mine = new Map<string, string>();
  const everyoneHas = new Set<string>();
  let counter = 0;
  // Pictures received, by sender: key → data URL. Messages that arrive before their pictures wait, in order.
  const theirs = new Map<string, Map<string, string>>();
  const waiting = new Map<string, { text: string; from: Sender }[]>();
  const handlers = new Set<(message: unknown, from: Sender) => void>();

  const pack = (message: unknown) => {
    const used: [string, string][] = [];
    const text = JSON.stringify(message, (_k, v: unknown) => {
      if (typeof v !== "string" || v.length < BIG || !v.startsWith("data:")) return v;
      let key = mine.get(v);
      if (!key) {
        key = `${Date.now().toString(36)}${(counter++).toString(36)}`;
        mine.set(v, key);
      }
      used.push([key, v]);
      return REF + key;
    });
    return { text, used };
  };

  const unpack = (text: string, from: Sender): unknown | undefined => {
    const known = theirs.get(from.identity);
    let missing = false;
    const value = JSON.parse(text, (_k, v: unknown) => {
      if (typeof v !== "string" || !v.startsWith(REF)) return v;
      const data = known?.get(v.slice(REF.length));
      if (data === undefined) missing = true;
      return data ?? v;
    }) as unknown;
    return missing ? undefined : value;
  };

  const deliver = (from: Sender) => {
    const queue = waiting.get(from.identity) ?? [];
    while (queue.length) {
      const value = unpack(queue[0]!.text, from);
      if (value === undefined) return;
      queue.shift();
      handlers.forEach((fn) => fn(value, from));
    }
  };

  const off = [] as (() => void)[];
  off.push(room.listen("stage-blob", (text, from) => {
    try {
      const { key, data } = JSON.parse(text) as { key: string; data: string };
      if (typeof key !== "string" || typeof data !== "string" || !data.startsWith("data:image/")) return;
      const known = theirs.get(from.identity) ?? new Map<string, string>();
      known.set(key, data);
      theirs.set(from.identity, known);
      deliver(from);
    } catch {
      /* not ours */
    }
  }));
  off.push(room.listen("stage", (text, from) => {
    const queue = waiting.get(from.identity) ?? [];
    queue.push({ text, from });
    waiting.set(from.identity, queue.slice(-500));
    try {
      deliver(from);
    } catch {
      queue.shift();
    }
  }));

  return {
    send(message, to) {
      const { text, used } = pack(message);
      for (const [key, data] of used) {
        // To one person: every picture the message uses. To everyone: only pictures not sent to everyone yet.
        if (!to && everyoneHas.has(key)) continue;
        void room.publish("stage-blob", JSON.stringify({ key, data }), { to });
        if (!to) everyoneHas.add(key);
      }
      void room.publish("stage", text, { to });
    },
    sendLossy(message) {
      void room.publish("stage", JSON.stringify(message), { lossy: true });
    },
    listen(fn) {
      handlers.add(fn);
      return () => void handlers.delete(fn);
    },
    close() {
      off.forEach((f) => f());
      handlers.clear();
    },
  };
}
