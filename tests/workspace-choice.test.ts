import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { splitWorkspace } from "@/lib/workspace-choice";

describe("the workspace a link is about (spec section 49.1.1)", () => {
  test("a link that names one opens it, without the name staying in the address", () => {
    assert.deepEqual(splitWorkspace("/student/courses/crs_1?workspace=sch_3"), { href: "/student/courses/crs_1", workspace: "sch_3" });
    assert.deepEqual(splitWorkspace("/a?tab=work&workspace=sch_3&x=1#top"), { href: "/a?tab=work&x=1#top", workspace: "sch_3" });
  });

  test("a link that names none, or home, is about the person's own school", () => {
    assert.deepEqual(splitWorkspace("/student/calendar"), { href: "/student/calendar", workspace: null });
    assert.deepEqual(splitWorkspace("/a?tab=work#top"), { href: "/a?tab=work#top", workspace: null });
    assert.deepEqual(splitWorkspace("/a?workspace=home"), { href: "/a", workspace: null });
    assert.deepEqual(splitWorkspace("/a?workspace="), { href: "/a", workspace: null });
  });
});

describe("a notification on the device", () => {
  /** What the service worker opens when a push with this link is tapped. */
  async function opened(href: string | undefined) {
    const on: Record<string, (e: unknown) => void> = {};
    let shown: { data: { href: string } } | undefined;
    const self = { addEventListener: (name: string, run: (e: unknown) => void) => (on[name] = run), registration: { showNotification: async (_: string, options: typeof shown) => void (shown = options) } };
    new Function("self", "clients", "caches", "fetch", readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"))(self, {}, {}, async () => {});
    let done: Promise<unknown> = Promise.resolve();
    on.push({ data: { json: () => ({ title: "New work", body: "Essay", href }) }, waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
    return shown?.data.href;
  }

  test("opens a school's page in the school, even in a tab left in Vacation Classes", async () => {
    assert.equal(await opened("/student/calendar"), "/student/calendar?workspace=home");
    assert.equal(await opened("/a?tab=work"), "/a?tab=work&workspace=home");
  });

  test("keeps the workspace the server named", async () => {
    assert.equal(await opened("/a?workspace=sch_3"), "/a?workspace=sch_3");
  });
});
