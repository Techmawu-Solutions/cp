import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { BoardKeeper, mergedBoard, type BoardSender } from "@/lib/live/board-keeper";
import type { BoardPage } from "@/lib/types";

/** The whiteboard of a running class, kept on the server a step at a time (spec section 32). */

const stroke = (id: string) => ({ id, by: "me", color: "#000", size: 3, pts: [0.1, 0.1] });
const page = (id: string, ...strokes: string[]): BoardPage => ({ id, strokes: strokes.map(stroke) });
const doc = (id: string): BoardPage => ({ id, strokes: [], background: { url: "data:x", w: 16, h: 9 } });

function setup() {
  const server = { order: [] as string[], pages: new Map<string, BoardPage>(), pictures: new Map<string, string>() };
  const log: string[] = [];
  let clock = 0;
  let fail: "" | "offline" | "hopeless" | "over" = "";
  const send: BoardSender = {
    async put(order, change) {
      if (fail) throw new Error(fail);
      if (change && "page" in change) {
        server.pages.set(change.page.id, change.page);
        log.push(change.page.id);
      } else if (change) {
        server.pictures.set(change.key, change.picture);
        log.push(`${change.key} picture`);
      } else log.push("order");
      for (const id of [...server.pages.keys()]) if (!order.includes(id)) server.pages.delete(id);
      server.order = order.filter((id) => server.pages.has(id));
      return order.filter((id) => !server.pages.has(id));
    },
    async picture(p) {
      return `pic-${p.strokes.length}`;
    },
    hopeless: (e) => (e as Error).message === "hopeless",
    over: (e) => (e as Error).message === "over",
  };
  const keeper = new BoardKeeper(send, () => clock);
  return { server, log, keeper, send, wait: (ms: number) => (clock += ms), fails: (f: typeof fail) => (fail = f) };
}

describe("keeping a class's board", () => {
  test("sends the page being written on first, one a step, and nothing when nothing changed", async () => {
    const t = setup();
    const board = [doc("a"), page("b", "1"), page("c", "2"), page("empty")];
    for (let i = 0; i < 3; i++) await t.keeper.step(board, "c");
    assert.deepEqual(t.log, ["c", "b", "a"]);
    assert.deepEqual(t.server.order, ["a", "b", "c"]);
    assert.equal(await t.keeper.step(board, "c"), false);
  });

  test("a page still being written on goes at most every ten seconds", async () => {
    const t = setup();
    await t.keeper.step([page("a", "1")]);
    t.wait(5_000);
    assert.equal(await t.keeper.step([page("a", "1", "2")]), false);
    t.wait(5_000);
    assert.equal(await t.keeper.step([page("a", "1", "2")]), true);
    assert.equal(t.server.pages.get("a")!.strokes.length, 2);
  });

  test("draws a page once its writing settles, and now and then while it doesn't", async () => {
    const t = setup();
    const settled = [page("a", "1")];
    await t.keeper.step(settled);
    assert.equal(await t.keeper.step(settled), false);
    t.wait(15_000);
    await t.keeper.step(settled);
    assert.equal(t.server.pictures.get("a"), "pic-1");
    // Written on without a rest: a picture comes all the same.
    const names = ["1"];
    for (let i = 0; i < 16; i++) {
      t.wait(5_000);
      names.push(`n${i}`);
      await t.keeper.step([page("a", ...names)]);
    }
    assert.notEqual(t.server.pictures.get("a"), "pic-1");
  });

  test("a document nobody wrote on needs no picture", async () => {
    const t = setup();
    const board = [doc("a")];
    await t.keeper.step(board);
    t.wait(100_000);
    assert.equal(await t.keeper.step(board), false);
    assert.deepEqual(t.log, ["a"]);
  });

  test("moved, deleted and cleared pages follow", async () => {
    const t = setup();
    const [a, b] = [page("a", "1"), page("b", "2")];
    await t.keeper.flush([a, b]);
    await t.keeper.step([b, a]);
    assert.deepEqual(t.server.order, ["b", "a"]);
    await t.keeper.step([b]);
    assert.deepEqual(t.server.order, ["b"]);
    await t.keeper.step([page("b")]);
    assert.deepEqual(t.server.order, []);
  });

  test("a lost connection is tried again, a page the server can't keep isn't", async () => {
    const t = setup();
    const board = [page("a", "1")];
    t.fails("offline");
    assert.equal(await t.keeper.step(board), false);
    t.fails("");
    assert.equal(await t.keeper.step(board), true);
    const big = page("b", "9");
    t.fails("hopeless");
    await t.keeper.step([...board, big]);
    t.fails("");
    t.log.length = 0;
    t.wait(1_000);
    await t.keeper.step([...board, big]);
    assert.ok(!t.log.includes("b"));
  });

  test("the end sends everything at once, and stops when the class takes no more", async () => {
    const t = setup();
    await t.keeper.flush([page("a", "1"), doc("b"), page("c", "2", "3")]);
    assert.deepEqual(t.server.order, ["a", "b", "c"]);
    assert.deepEqual([...t.server.pictures], [["a", "pic-1"], ["c", "pic-2"]]);
    t.fails("over");
    await t.keeper.flush([page("a", "1", "2")]);
    t.fails("");
    await t.keeper.flush([page("a", "1", "2")]);
    assert.equal(t.server.pages.get("a")!.strokes.length, 1);
  });

  test("pages the server gave back aren't sent again", async () => {
    const t = setup();
    const back = [page("a", "1"), page("b", "2")];
    back.forEach((p) => t.server.pages.set(p.id, p));
    t.keeper.know(back);
    assert.equal(await t.keeper.step(back), false);
    t.wait(10_000);
    await t.keeper.step([{ ...back[0]!, strokes: [...back[0]!.strokes, stroke("9")] }, back[1]!]);
    assert.deepEqual(t.log, ["a"]);
    assert.deepEqual(t.server.order, ["a", "b"]);
  });

  test("a returning teacher gets the kept pages, then what only this screen has", () => {
    const kept = [page("a", "1", "2"), page("b", "3")];
    assert.deepEqual(mergedBoard(kept, [page("a", "1"), page("new", "9"), page("blank")]).map((p) => [p.id, p.strokes.length]), [["a", 2], ["b", 1], ["new", 1]]);
  });
});
