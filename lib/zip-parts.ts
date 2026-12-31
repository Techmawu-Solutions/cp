import { keepTrying } from "@/lib/keep-trying";

/*
 * Reading a file inside a zip without downloading the whole zip. A PowerPoint file is a zip whose
 * pictures are nearly all of its size, so the viewer (lib/deck.ts) fetches the slides' own text first
 * and each picture when its slide comes near. The server and the bucket both send a file in parts.
 */

/** A file that can be read in parts; `to` isn't included. */
export interface PartSource {
  size: number;
  read(from: number, to: number): Promise<Uint8Array>;
}

export interface ZipEntry {
  name: string;
  /** 0 as it is, 8 deflated. */
  method: number;
  crc: number;
  packed: number;
  size: number;
  /** Where its part of the zip starts and ends. */
  from: number;
  to: number;
}

/** Fetched at once: often a whole small file, and the start of every zip. */
const FIRST = 128 * 1024;
/** The list of files is at the end. A comment of up to 64 KB can follow it, but hardly any file has one. */
const TAILS = [24 * 1024, 66 * 1024];
/** Parts this close are fetched together: one more trip takes longer than the bytes between them. */
const GAP = 32 * 1024;

export function sourceOfBytes(bytes: Uint8Array): PartSource {
  return { size: bytes.length, read: async (from, to) => bytes.subarray(from, to) };
}

/** Opens an address in parts, or whole when it can't be sent in parts. */
export async function openSource(url: string, get: typeof fetch = fetch): Promise<PartSource> {
  // A dropped connection is tried again; an answer that says no isn't.
  const ask = (from?: number, to?: number) =>
    keepTrying(async () => {
      const r = await get(url, from === undefined ? undefined : { headers: { Range: `bytes=${from}-${to! - 1}` } });
      return { status: r.status, range: r.headers.get("Content-Range"), bytes: r.ok ? new Uint8Array(await r.arrayBuffer()) : null };
    }, 4);
  const whole = (all: Awaited<ReturnType<typeof ask>>) => {
    if (!all.bytes) throw new Error(String(all.status));
    return sourceOfBytes(all.bytes);
  };
  const start = await ask(0, FIRST);
  if (start.status !== 206) return whole(start);
  const size = Number(/\/(\d+)$/.exec(start.range ?? "")?.[1]);
  // It came in parts without saying how long it is.
  if (!size) return whole(await ask());
  const first = start.bytes!;
  if (first.length >= size) return sourceOfBytes(first);
  return {
    size,
    async read(from, to) {
      if (to <= first.length) return first.subarray(from, to);
      const part = await ask(from, to);
      if (part.status !== 206) throw new Error(String(part.status));
      if (part.bytes!.length !== to - from) throw new Error("The part didn't arrive complete.");
      return part.bytes!;
    },
  };
}

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

/** The files in the zip, in the order they are stored. */
export async function zipEntries(source: PartSource): Promise<ZipEntry[]> {
  let tail = new Uint8Array();
  let end = -1;
  for (const length of TAILS) {
    tail = new Uint8Array(await source.read(Math.max(0, source.size - length), source.size));
    end = tail.length - 22;
    while (end >= 0 && view(tail).getUint32(end, true) !== 0x06054b50) end--;
    if (end >= 0 || tail.length === source.size) break;
  }
  if (end < 0) throw new Error("Not a zip file.");
  const tailFrom = source.size - tail.length;
  const t = view(tail);
  const count = t.getUint16(end + 10, true);
  const length = t.getUint32(end + 12, true);
  const start = t.getUint32(end + 16, true);
  // Zips over 4 GB keep their list elsewhere; no upload is that large.
  if (count === 0xffff || start === 0xffffffff || start + length > source.size) throw new Error("Not a zip file this reads.");
  const list = start >= tailFrom ? tail.subarray(start - tailFrom, start - tailFrom + length) : await source.read(start, start + length);
  const l = view(list);
  const entries: ZipEntry[] = [];
  for (let at = 0, n = 0; n < count; n++) {
    if (at + 46 > list.length || l.getUint32(at, true) !== 0x02014b50) throw new Error("Not a zip file this reads.");
    const nameLength = l.getUint16(at + 28, true);
    entries.push({
      name: new TextDecoder().decode(list.subarray(at + 46, at + 46 + nameLength)),
      method: l.getUint16(at + 10, true),
      crc: l.getUint32(at + 16, true),
      packed: l.getUint32(at + 20, true),
      size: l.getUint32(at + 24, true),
      from: l.getUint32(at + 42, true),
      to: start,
    });
    at += 46 + nameLength + l.getUint16(at + 30, true) + l.getUint16(at + 32, true);
  }
  entries.sort((a, b) => a.from - b.from);
  entries.forEach((e, i) => (e.to = entries[i + 1]?.from ?? start));
  return entries;
}

/** An entry's stored bytes, from the part of the zip it is in. */
function packedBytes(e: ZipEntry, part: Uint8Array): Uint8Array {
  const v = view(part);
  if (part.length < 30 || v.getUint32(0, true) !== 0x04034b50) throw new Error("Not a zip file this reads.");
  const at = 30 + v.getUint16(26, true) + v.getUint16(28, true);
  return part.subarray(at, at + e.packed);
}

/** One file from the zip, unpacked. */
export async function readEntry(source: PartSource, e: ZipEntry): Promise<Uint8Array> {
  return unpack({ ...e, data: packedBytes(e, await source.read(e.from, e.to)) });
}

/** A stored file's own bytes. */
export async function unpack(file: Pick<StoredFile, "method" | "size" | "data">): Promise<Uint8Array> {
  if (file.method === 0) return file.data;
  const { inflateSync } = await import("fflate");
  return inflateSync(file.data, { out: new Uint8Array(file.size) });
}

export interface StoredFile {
  name: string;
  method: number;
  crc: number;
  size: number;
  data: Uint8Array;
}

/** Several files as they are stored, fetched in as few parts as possible. */
export async function storedFiles(source: PartSource, entries: ZipEntry[]): Promise<StoredFile[]> {
  const groups: ZipEntry[][] = [];
  for (const e of entries) {
    const last = groups.at(-1);
    if (last && e.from - last.at(-1)!.to <= GAP) last.push(e);
    else groups.push([e]);
  }
  const out: StoredFile[] = [];
  const next = async () => {
    for (let g = groups.shift(); g; g = groups.shift()) {
      const from = g[0]!.from;
      const part = await source.read(from, g.at(-1)!.to);
      for (const e of g) out.push({ name: e.name, method: e.method, crc: e.crc, size: e.size, data: packedBytes(e, part.subarray(e.from - from, e.to - from)) });
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  return out;
}

/** A zip of files that are packed already. */
export function writeZip(files: StoredFile[]): Uint8Array<ArrayBuffer> {
  const names = files.map((f) => new TextEncoder().encode(f.name));
  const length = files.reduce((n, f, i) => n + 30 + 46 + 2 * names[i]!.length + f.data.length, 22);
  const out = new Uint8Array(length);
  const v = view(out);
  const head = (at: number, f: StoredFile, name: Uint8Array) => {
    v.setUint16(at, 20, true); // version needed
    v.setUint16(at + 2, 0x0800, true); // names in UTF-8
    v.setUint16(at + 4, f.method, true);
    v.setUint32(at + 10, f.crc, true);
    v.setUint32(at + 14, f.data.length, true);
    v.setUint32(at + 18, f.size, true);
    v.setUint16(at + 22, name.length, true);
  };
  let at = 0;
  const starts = files.map((f, i) => {
    const start = at;
    v.setUint32(at, 0x04034b50, true);
    head(at + 4, f, names[i]!);
    out.set(names[i]!, at + 30);
    out.set(f.data, at + 30 + names[i]!.length);
    at += 30 + names[i]!.length + f.data.length;
    return start;
  });
  const list = at;
  files.forEach((f, i) => {
    v.setUint32(at, 0x02014b50, true);
    v.setUint16(at + 4, 20, true);
    head(at + 6, f, names[i]!);
    v.setUint32(at + 42, starts[i]!, true);
    out.set(names[i]!, at + 46);
    at += 46 + names[i]!.length;
  });
  v.setUint32(at, 0x06054b50, true);
  v.setUint16(at + 8, files.length, true);
  v.setUint16(at + 10, files.length, true);
  v.setUint32(at + 12, at - list, true);
  v.setUint32(at + 16, list, true);
  return out;
}
