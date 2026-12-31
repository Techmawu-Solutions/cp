import { openSource, readEntry, storedFiles, writeZip, zipEntries, type PartSource, type StoredFile, type ZipEntry } from "@/lib/zip-parts";

/*
 * A PowerPoint file, opened without its pictures. pptx-preview reads a whole file and puts every picture
 * of every slide on the page at once: 34 MB before the first slide shows, and too much for a phone. It is
 * given a copy whose pictures are tiny stand-ins instead, and each real one is put in when it arrives.
 */

const MEDIA = "ppt/media/";
/** A clear 1 x 1 picture, 42 bytes, so its base64 ends on a whole character and the name can follow it. */
const CLEAR = "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  ogg: "video/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
};
/** Two pictures this large are fetched one after the other: side by side, a weak connection shows both late. */
const LARGE = 500_000;
const typeOf = (name: string) => TYPES[name.split(".").pop()!.toLowerCase()];

/** What stands in for a picture: a clear picture that carries the real one's name. */
export function standIn(name: string): Uint8Array {
  const clear = Uint8Array.from(atob(CLEAR), (c) => c.charCodeAt(0));
  const text = new TextEncoder().encode(name);
  const out = new Uint8Array(clear.length + text.length);
  out.set(clear);
  out.set(text, clear.length);
  return out;
}

/** The picture a drawn stand-in is for: from an address, or a CSS `url("…")`. */
export function standsFor(address: string | null | undefined): string | null {
  const text = /;base64,([A-Za-z0-9+/=]+)/.exec(address ?? "")?.[1];
  if (!text?.startsWith(CLEAR)) return null;
  return new TextDecoder().decode(Uint8Array.from(atob(text.slice(CLEAR.length)), (c) => c.charCodeAt(0)));
}

export class Deck {
  private readonly made = new Map<string, string>();
  private readonly waiting = new Map<string, { promise: Promise<string>; done: (url: string) => void; fail: (e: unknown) => void }>();
  private queue: string[] = [];
  private working: number[] = [];
  private closed = false;

  /** The file to draw, with stand-ins for its pictures. */
  readonly file: ArrayBuffer;
  private readonly source: PartSource;
  private readonly media: Map<string, ZipEntry>;

  private constructor(file: ArrayBuffer, source: PartSource, media: Map<string, ZipEntry>) {
    this.file = file;
    this.source = source;
    this.media = media;
  }

  static async open(url: string): Promise<Deck> {
    const source = await openSource(url);
    const entries = await zipEntries(source);
    const media = new Map(entries.filter((e) => e.name.startsWith(MEDIA)).map((e) => [e.name, e]));
    // Its text, layouts, colours and charts. Fonts, embedded workbooks and the thumbnail aren't drawn.
    const files = await storedFiles(source, entries.filter((e) => /\.(xml|rels)$/i.test(e.name)));
    const clear = [...media.keys()].map((name): StoredFile => {
      const data = standIn(name);
      return { name, method: 0, crc: 0, size: data.length, data };
    });
    return new Deck(writeZip([...files, ...clear]).buffer, source, media);
  }

  /** How large a picture, video or sound is; null when the browser can't show its kind (.emf, .wmf, .tiff). */
  sizeOf(name: string): number | null {
    const e = this.media.get(name);
    return e && typeOf(name) ? e.size : null;
  }

  /** A picture's own address, fetched once. Those on screen go `first`, before the ones fetched ahead. */
  address(name: string, first = false): Promise<string> {
    const made = this.made.get(name);
    if (made) return Promise.resolve(made);
    let wait = this.waiting.get(name);
    if (!wait) {
      let done!: (url: string) => void, fail!: (e: unknown) => void;
      const promise = new Promise<string>((y, n) => ((done = y), (fail = n)));
      this.waiting.set(name, (wait = { promise, done, fail }));
      if (first) this.queue.unshift(name);
      else this.queue.push(name);
    } else if (first && this.queue.includes(name)) {
      this.queue = [name, ...this.queue.filter((q) => q !== name)];
    }
    // Once everything asked for in this moment is in its place, so the right one is fetched first.
    queueMicrotask(() => void this.work());
    return wait.promise;
  }

  private async work(): Promise<void> {
    while (this.queue.length && this.working.length < (this.working.some((size) => size > LARGE) ? 1 : 2)) {
      const name = this.queue.shift()!;
      const size = this.media.get(name)!.packed;
      const wait = this.waiting.get(name)!;
      this.working.push(size);
      try {
        const bytes = await readEntry(this.source, this.media.get(name)!);
        if (this.closed) throw new Error("Closed.");
        const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: typeOf(name) }));
        this.made.set(name, url);
        wait.done(url);
      } catch (e) {
        wait.fail(e);
      }
      this.waiting.delete(name);
      this.working.splice(this.working.indexOf(size), 1);
      // Room for a second one again, after a large one.
      void this.work();
    }
  }

  close(): void {
    this.closed = true;
    for (const name of this.queue) {
      this.waiting.get(name)?.fail(new Error("Closed."));
      this.waiting.delete(name);
    }
    this.queue = [];
    this.made.forEach((url) => URL.revokeObjectURL(url));
    this.made.clear();
  }
}
