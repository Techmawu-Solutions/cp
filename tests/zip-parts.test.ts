import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { strToU8, unzipSync, zipSync } from "fflate";
import { Deck, standIn, standsFor } from "@/lib/deck";
import { openSource, readEntry, sourceOfBytes, storedFiles, writeZip, zipEntries } from "@/lib/zip-parts";

const noise = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 7919 + (i >> 3) * 31) % 251);
const photo = noise(900_000);
const slide = strToU8("<p:sld>Fashion promotion</p:sld>".repeat(200));
const deck = zipSync({
  "[Content_Types].xml": strToU8("<Types/>"),
  "ppt/slides/slide1.xml": slide,
  "ppt/media/image1.jpeg": [photo, { level: 0 }],
  "ppt/media/image2.png": noise(5000),
  "ppt/media/image3.emf": noise(50),
  "ppt/embeddings/book.xlsx": noise(400_000),
  "docProps/thumbnail.jpeg": noise(3000),
  "ppt/slides/_rels/slide1.xml.rels": strToU8("<Relationships/>"),
});

/** A server that sends parts, and counts what it sent. */
function server(file: Uint8Array, opts: { parts?: boolean; says?: boolean } = {}) {
  const sent = { bytes: 0, requests: 0 };
  const get = (async (_url: string, init?: RequestInit) => {
    sent.requests++;
    const range = /bytes=(\d+)-(\d+)/.exec(new Headers(init?.headers).get("Range") ?? "");
    if (!range || opts.parts === false) {
      sent.bytes += file.length;
      return new Response(file.slice(), { status: 200 });
    }
    const part = file.slice(Number(range[1]), Number(range[2]) + 1);
    sent.bytes += part.length;
    return new Response(part, { status: 206, headers: opts.says === false ? {} : { "Content-Range": `bytes ${range[1]}-${Number(range[1]) + part.length - 1}/${file.length}` } });
  }) as typeof fetch;
  return { sent, get };
}

describe("reading a presentation in parts (spec section 27.1)", () => {
  test("reads one file from the zip without the rest", async () => {
    const { get, sent } = server(deck);
    const source = await openSource("x", get);
    const entries = await zipEntries(source);
    assert.equal(entries.length, 8);
    const one = entries.find((e) => e.name === "ppt/slides/slide1.xml")!;
    assert.deepEqual(await readEntry(source, one), slide);
    assert.ok(sent.bytes < 400_000, `${sent.bytes} of ${deck.length}`);
    assert.deepEqual(await readEntry(source, entries.find((e) => e.name.endsWith("image1.jpeg"))!), photo);
  });

  test("works when the file comes whole, or without its length", async () => {
    for (const opts of [{ parts: false }, { says: false }]) {
      const source = await openSource("x", server(deck, opts).get);
      assert.equal(source.size, deck.length);
      assert.equal((await zipEntries(source)).length, 8);
    }
  });

  test("goes on after the connection drops", async () => {
    const { get } = server(deck);
    let asked = 0;
    const source = await openSource("x", ((url: string, init?: RequestInit) => (++asked === 2 ? Promise.reject(new TypeError("Failed to fetch")) : get(url, init))) as typeof fetch);
    assert.equal((await zipEntries(source)).length, 8);
    assert.equal(asked, 3);
  });

  test("says no to a missing file, and to one that isn't a zip", async () => {
    await assert.rejects(openSource("x", (async () => new Response("", { status: 403 })) as unknown as typeof fetch));
    await assert.rejects(zipEntries(sourceOfBytes(noise(100_000))));
    await assert.rejects(zipEntries(sourceOfBytes(new Uint8Array(3))));
  });

  test("writes a zip of the files as they were packed", async () => {
    const source = sourceOfBytes(deck);
    const entries = (await zipEntries(source)).filter((e) => !e.name.startsWith("ppt/embeddings/"));
    const again = unzipSync(writeZip(await storedFiles(source, entries)));
    assert.deepEqual(Object.keys(again).sort(), entries.map((e) => e.name).sort());
    assert.deepEqual(again["ppt/slides/slide1.xml"], slide);
    assert.deepEqual(again["ppt/media/image1.jpeg"], photo);
  });

  test("a stand-in carries the name of its picture", () => {
    const address = `data:image/png;base64,${Buffer.from(standIn("ppt/media/image1.jpeg")).toString("base64")}`;
    assert.equal(standsFor(address), "ppt/media/image1.jpeg");
    assert.equal(standsFor(`url("${address}")`), "ppt/media/image1.jpeg");
    assert.equal(standsFor("data:image/png;base64,iVBORw0KGgo="), null);
    assert.equal(standsFor("https://example.test/a.png"), null);
    assert.equal(standsFor(null), null);
  });

  test("a deck opens with stand-ins, and gives each real picture once", async (t) => {
    const { get, sent } = server(deck);
    t.mock.method(globalThis, "fetch", get);
    const opened = await Deck.open("x");
    const files = unzipSync(new Uint8Array(opened.file));
    assert.deepEqual(files["ppt/slides/slide1.xml"], slide);
    assert.deepEqual(files["ppt/media/image1.jpeg"], standIn("ppt/media/image1.jpeg"));
    assert.equal(files["ppt/embeddings/book.xlsx"], undefined);
    assert.equal(files["docProps/thumbnail.jpeg"], undefined);
    assert.equal(opened.sizeOf("ppt/media/image1.jpeg"), photo.length);
    assert.equal(opened.sizeOf("ppt/media/image3.emf"), null);
    const before = sent.requests;
    const [a, b] = await Promise.all([opened.address("ppt/media/image1.jpeg"), opened.address("ppt/media/image1.jpeg", true)]);
    assert.equal(a, b);
    assert.deepEqual(new Uint8Array(await (await fetchBlob(a)).arrayBuffer()), photo);
    assert.equal(sent.requests, before + 1);
    opened.close();
  });

  test("fetches the pictures on screen first, whatever order they were asked for in", async (t) => {
    const { get } = server(deck);
    t.mock.method(globalThis, "fetch", get);
    const opened = await Deck.open("x");
    const came: string[] = [];
    const ask = (name: string, first: boolean) => opened.address(name, first).then(() => came.push(name));
    await Promise.all([ask("ppt/media/image2.png", false), ask("ppt/media/image1.jpeg", true)]);
    assert.deepEqual(came, ["ppt/media/image1.jpeg", "ppt/media/image2.png"]);
    opened.close();
  });
});

/** The bytes behind a blob address (node keeps them itself; `fetch` is replaced above). */
async function fetchBlob(address: string): Promise<Blob> {
  const { resolveObjectURL } = await import("node:buffer");
  return resolveObjectURL(address) as unknown as Blob;
}
