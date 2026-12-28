import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { withScopeInAddress } from "@/lib/api/client";
import { earlyStartScript, takeEarlyStart } from "@/lib/api/early-start";
import { keepStart, type Start } from "@/lib/api/identity";
import { schoolKey } from "@/lib/api/workspace";
import { createSeed as demoSeed, DB_VERSION as DEMO_VERSION } from "@/lib/data/seed";
import { createSeed as liveSeed, DB_VERSION as LIVE_VERSION } from "@/lib/data/seed-live";

/** Runs the page's script as a browser at this address would, and says what it asked for. */
function runAt(address: string, byHost?: string, broken = false): { asked: string[]; kept: unknown } {
  const { hostname, pathname } = new URL(address);
  const asked: string[] = [];
  const window: { katonStart?: unknown } = {};
  const fetch = (url: string) => {
    if (broken) throw new Error("blocked");
    asked.push(url);
    return Promise.resolve();
  };
  new Function("location", "window", "fetch", earlyStartScript("https://classapi.techmawu.com/", byHost))({ hostname, pathname }, window, fetch);
  return { asked, kept: window.katonStart };
}

describe("the request sent before the app loads", () => {
  const byHost = "classroom.jubenpharmacy.com=https://classapi.jubenpharmacy.com";

  test("goes to the server of the address in use", () => {
    assert.deepEqual(runAt("https://classroom.techmawu.com/login", byHost).asked, ["https://classapi.techmawu.com/api/v1/me/start"]);
    assert.deepEqual(runAt("https://classroom.jubenpharmacy.com/teacher/dashboard", byHost).asked, ["https://classapi.jubenpharmacy.com/api/v1/me/start"]);
    assert.ok(runAt("https://classroom.techmawu.com/login").kept);
  });

  test("is left out of pages anyone can read, and a blocked request breaks nothing", () => {
    for (const page of ["privacy", "terms", "check/ABC123"]) assert.deepEqual(runAt(`https://classroom.techmawu.com/${page}`).asked, []);
    assert.deepEqual(runAt("https://classroom.techmawu.com/login", undefined, true), { asked: [], kept: undefined });
  });

  test("can't be ended early by what is written into it", () => {
    assert.ok(!earlyStartScript("https://x.example/</script><script>", "a</script>=https://b.example").includes("</script>"));
  });

  test("is used once", () => {
    const g = globalThis as { window?: unknown };
    g.window = { katonStart: Promise.resolve("answer") };
    try {
      assert.ok(takeEarlyStart());
      assert.equal(takeEarlyStart(), null);
    } finally {
      delete g.window;
    }
    assert.equal(takeEarlyStart(), null);
  });
});

describe("a read's school and session", () => {
  test("move from the headers into the address, beside what is already there", () => {
    const moved = withScopeInAddress(new Request("https://api.example/v1/students?page=2&search=a%20b", { headers: { Accept: "application/json", "X-Workspace": "U2Nob29sOjE=", "X-Academic-Session": "QWNhZDoy" } }));
    const url = new URL(moved.url);
    assert.deepEqual(Object.fromEntries(url.searchParams), { page: "2", search: "a b", _workspace: "U2Nob29sOjE=", _session: "QWNhZDoy" });
    assert.equal(moved.headers.get("X-Workspace"), null);
    assert.equal(moved.headers.get("X-Academic-Session"), null);
    assert.equal(moved.headers.get("Accept"), "application/json");
  });

  test("leave a request without them alone, and keep its cancel signal", () => {
    const plain = new Request("https://api.example/v1/me");
    assert.equal(withScopeInAddress(plain), plain);
    const stop = new AbortController();
    const moved = withScopeInAddress(new Request("https://api.example/v1/x", { headers: { "X-Workspace": "a" }, signal: stop.signal }));
    stop.abort();
    assert.ok(moved.signal.aborted);
  });
});

test("the start answer fills in the school and its years, so no page asks for them again", () => {
  const client = new QueryClient();
  const start = { me: { id: "u", school_id: "s" }, workspace: { id: "s", name: "Ridgeview" }, years: [{ id: "y" }] } as unknown as Start;
  assert.equal(keepStart(client, start), start.me);
  assert.deepEqual(client.getQueryData(schoolKey("s", "workspace")), start.workspace);
  assert.deepEqual(client.getQueryData(schoolKey("s", "years")), start.years);
  // Someone who may not see the years, or has no school: nothing is made up for them.
  const other = new QueryClient();
  keepStart(other, { me: { id: "u", school_id: null }, workspace: null, years: null } as unknown as Start);
  assert.equal(other.getQueryCache().getAll().length, 0);
});

test("the live build's stand-in has every list the demo has, and no schools or people", () => {
  const live = liveSeed();
  assert.deepEqual(Object.keys(live).sort(), Object.keys(demoSeed()).sort());
  assert.deepEqual([live.schools, live.users, live.students, live.roles], [[], [], [], []]);
  // A different number, so a browser drops demo data it kept from an earlier build.
  assert.notEqual(LIVE_VERSION, DEMO_VERSION);
});
