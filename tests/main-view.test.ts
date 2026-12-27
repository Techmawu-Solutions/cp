import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { mainOf } from "@/lib/live/main-view";

const person = (identity: string, over: Partial<{ role: string; isLocal: boolean; screen: boolean; speaking: boolean }> = {}) => ({ identity, role: "member", isLocal: false, screen: false, speaking: false, ...over });

describe("the live class's main view", () => {
  const teacher = person("t", { role: "host" });
  const ama = person("ama", { isLocal: true });
  const kofi = person("kofi", { speaking: true });

  test("the teacher stays there while someone else talks", () => {
    assert.equal(mainOf([ama, kofi, teacher], null)?.person.identity, "t");
    assert.equal(mainOf([{ ...teacher, isLocal: true }, kofi], null)?.person.identity, "t", "on the teacher's own screen too");
  });
  test("a pinned person takes it, until they leave", () => {
    assert.equal(mainOf([ama, kofi, teacher], "kofi")?.person.identity, "kofi");
    assert.equal(mainOf([ama, teacher], "kofi")?.person.identity, "t");
  });
  test("a shared screen comes before the teacher, but not before a pin", () => {
    const sharing = [ama, kofi, { ...teacher, screen: true }];
    assert.deepEqual([mainOf(sharing, null)?.person.identity, mainOf(sharing, null)?.screen], ["t", true]);
    assert.deepEqual([mainOf(sharing, "kofi")?.person.identity, mainOf(sharing, "kofi")?.screen], ["kofi", false]);
  });
  test("a breakout group without the teacher keeps one person, whoever talks", () => {
    const esi = person("esi");
    assert.equal(mainOf([ama, esi, kofi], null)?.person.identity, "esi");
    assert.equal(mainOf([], null), null);
  });
});
