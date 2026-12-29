"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { paths } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { uploadFile } from "@/lib/api/courses";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import { pageHasContent } from "@/lib/board";
import { useScope } from "@/lib/session";
import type { BoardPage, ID, PageBackground, Stroke } from "@/lib/types";

/**
 * A teacher's saved flip charts on the server (spec section 32, cpback
 * Phase 6d). Pictures go up first (POST board-pictures) and a page names
 * them as `file:<id>`; opening a chart brings them back as data URLs, so the
 * board can draw and export them like any picture it was given.
 */

export type ApiFlipChart = paths["/v1/flip-charts"]["get"]["responses"][200]["content"]["application/json"]["data"][number];
export type ApiFlipChartWhole = paths["/v1/flip-charts/{flipChart}"]["get"]["responses"][200]["content"]["application/json"]["data"];
type ServerPage = ApiFlipChartWhole["pages"][number];
type PageInput = { strokes: Stroke[]; background: { file_id: string; width: number; height: number; label: string | null } | null };

const flipKey = (schoolId: ID | null) => schoolKey(schoolId, "flip-charts");
const REF = "file:";
/** Pictures the server takes (2 MB); bigger ones are shrunk first. */
const MAX_PICTURE = 1_900_000;

/** Pictures already on the server, by their data URL (or address), so saving again sends nothing twice. */
const known = new Map<string, ID>();

/** My saved flip charts, last saved first. */
export function useFlipCharts(enabled = true) {
  const { schoolId } = useScope();
  const query = useQuery({
    queryKey: flipKey(schoolId),
    queryFn: async () => (await unwrap(api.GET("/v1/flip-charts", { headers: scope(schoolId!) }))).data,
    enabled: enabled && usesApi("school") && !!schoolId,
    retry: retryUnlessRefused,
  });
  return { query, charts: query.data ?? [] };
}

/** Saving, opening, renaming, copying and deleting flip charts, keeping the list fresh. */
export function useFlipChartActions() {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const fresh = () => client.invalidateQueries({ queryKey: flipKey(schoolId) });
  const headers = () => scope(schoolId!);
  return {
    /** Saves the board's pages: as a new chart, or in place of an open one's. */
    save: async (input: { id?: ID; title: string; liveId?: ID; pages: BoardPage[] }) => {
      const pages = await toServerPages(schoolId!, input.pages);
      const body = { title: input.title.trim(), live_class_id: input.liveId ?? null, pages };
      const saved = input.id
        ? (await unwrap(api.PATCH("/v1/flip-charts/{flipChart}", { headers: headers(), params: { path: { flipChart: input.id } }, body }))).data
        : (await unwrap(api.POST("/v1/flip-charts", { headers: headers(), body }))).data;
      await fresh();
      return saved;
    },
    /** A chart's pages, ready for the board. */
    open: async (id: ID) => {
      const chart = (await unwrap(api.GET("/v1/flip-charts/{flipChart}", { headers: headers(), params: { path: { flipChart: id } } }))).data;
      return { chart, pages: await toBoardPages(chart.pages) };
    },
    rename: async (id: ID, title: string) => {
      await unwrap(api.PATCH("/v1/flip-charts/{flipChart}", { headers: headers(), params: { path: { flipChart: id } }, body: { title: title.trim() } }));
      await fresh();
    },
    duplicate: async (id: ID) => {
      const copy = (await unwrap(api.POST("/v1/flip-charts/{flipChart}/copies", { headers: headers(), params: { path: { flipChart: id } } }))).data;
      await fresh();
      return copy;
    },
    remove: async (id: ID) => {
      await unwrap(api.DELETE("/v1/flip-charts/{flipChart}", { headers: headers(), params: { path: { flipChart: id } } }));
      await fresh();
    },
    /** Adds page images to the course's latest section, as documents. Answers with how many were added. */
    addToCourse: (courseId: ID, pages: BoardImage[], description: string) => addBoardImagesToCourse(schoolId!, sessionId, courseId, pages, description),
  };
}

/** The first page of a listed chart, for a thumbnail: its pictures from their addresses. */
export function thumbPage(page: ServerPage | null | undefined): BoardPage | null {
  if (!page) return null;
  return {
    id: page.id,
    strokes: (page.strokes as unknown as Stroke[]).flatMap((s) => (s.src?.startsWith(REF) ? (page.pictures[s.src] ? [{ ...s, src: page.pictures[s.src] }] : []) : [s])),
    background: page.background?.url ? { url: page.background.url, w: page.background.width, h: page.background.height, label: page.background.label ?? undefined } : undefined,
  };
}

/**
 * Board pages as the server keeps them: empty pages left out, every picture
 * uploaded (once) and named by its file id.
 */
export async function toServerPages(schoolId: ID, pages: BoardPage[]): Promise<PageInput[]> {
  const out: PageInput[] = [];
  // One at a time: a board can hold many pictures, and uploads are rate-limited.
  for (const page of pages.filter(pageHasContent)) {
    const strokes: Stroke[] = [];
    for (const s of page.strokes) strokes.push(s.src ? { ...s, src: `${REF}${await pictureId(schoolId, s.src)}` } : s);
    const bg = page.background;
    out.push({ strokes, background: bg ? { file_id: await pictureId(schoolId, bg.url), width: Math.max(1, Math.round(bg.w)), height: Math.max(1, Math.round(bg.h)), label: bg.label ?? null } : null });
  }
  return out;
}

/** A chart's pages for the board, pictures fetched as data URLs. A picture that can't be fetched is left out. */
export async function toBoardPages(pages: ServerPage[]): Promise<BoardPage[]> {
  return Promise.all(
    pages.map(async (page) => {
      const strokes = await Promise.all(
        (page.strokes as unknown as Stroke[]).map(async (s) => {
          if (!s.src?.startsWith(REF)) return s;
          const address = page.pictures[s.src];
          if (!address) return null;
          const url = await asDataUrl(address);
          known.set(url, s.src.slice(REF.length));
          return { ...s, src: url };
        }),
      );
      let background: PageBackground | undefined;
      if (page.background?.url) {
        const url = await asDataUrl(page.background.url);
        known.set(url, page.background.file_id);
        background = { url, w: page.background.width, h: page.background.height, label: page.background.label ?? undefined };
      }
      return { id: page.id, strokes: strokes.filter((s): s is Stroke => s !== null), ...(background ? { background } : {}) };
    }),
  );
}

async function pictureId(schoolId: ID, src: string): Promise<ID> {
  const had = known.get(src);
  if (had) return had;
  const dataUrl = await shrink(src.startsWith("data:") ? src : await asDataUrl(src));
  const id = await uploadBoardPicture(schoolId, dataUrl);
  known.set(src, id);
  known.set(dataUrl, id);
  return id;
}

/** Uploads a picture (a data URL, 2 MB at most) for the teacher's board and answers with its file id. */
export async function uploadBoardPicture(schoolId: ID, dataUrl: string): Promise<ID> {
  return (await unwrap(api.POST("/v1/board-pictures", { headers: scope(schoolId), body: { data_url: dataUrl } }))).data.id;
}

/** Fetches a picture as a data URL; when it can't be fetched, the address itself. */
async function asDataUrl(address: string): Promise<string> {
  if (address.startsWith("data:")) return address;
  try {
    const res = await fetch(address);
    if (!res.ok) return address;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return address;
  }
}

/** A picture too big for the server, redrawn smaller as a JPEG. SVG and other kinds become PNG. */
async function shrink(dataUrl: string): Promise<string> {
  const kindOk = /^data:image\/(png|jpeg|gif|webp);base64,/.test(dataUrl);
  if (kindOk && dataUrl.length * 0.75 <= MAX_PICTURE) return dataUrl;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("This picture couldn't be read."));
    i.src = dataUrl;
  });
  for (const width of [1920, 1440, 1024]) {
    const w = Math.min(width, img.naturalWidth || width);
    const h = Math.round((w * (img.naturalHeight || w)) / (img.naturalWidth || w));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const out = kindOk ? c.toDataURL("image/jpeg", 0.85) : c.toDataURL("image/png");
    if (out.length * 0.75 <= MAX_PICTURE) return out;
  }
  throw new Error("A picture on the board is too big to save.");
}

/** A board page rendered as a PNG data URL, with the title it gets in the course. */
export interface BoardImage {
  title: string;
  image: string;
}

/** "Title (page 2)" for each of a set of page images, or the title alone for one. */
export function titledPages(title: string, images: string[]): BoardImage[] {
  return images.map((image, i) => ({ title: images.length > 1 ? `${title} (page ${i + 1})` : title, image }));
}

/**
 * Page images added to a course's latest section as documents, for students
 * to look back at (spec section 32). Answers with how many were added; 0
 * when the course has no section yet.
 */
export async function addBoardImagesToCourse(schoolId: ID, sessionId: ID | null, courseId: ID, pages: BoardImage[], description: string): Promise<number> {
  if (pages.length === 0) return 0;
  const headers = scope(schoolId, sessionId);
  const course = (await unwrap(api.GET("/v1/courses/{course}", { params: { path: { course: courseId } }, headers }))).data;
  const section = course.sections?.at(-1);
  if (!section) return 0;
  const stamp = new Date().toISOString().slice(0, 10);
  for (const [i, page] of pages.entries()) {
    const slug = page.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "whiteboard";
    const blob = await (await fetch(page.image)).blob();
    const file = new File([blob], `${slug}-${stamp}-${i + 1}.png`, { type: "image/png" });
    const fileId = await uploadFile(schoolId, sessionId, file);
    await unwrap(
      api.POST("/v1/sections/{section}/items", {
        headers,
        params: { path: { section: section.id } },
        body: { type: "document", title: page.title.slice(0, 190), description, file_id: fileId, published: true, learning_outcomes: [], learning_indicators: [] },
      }),
    );
  }
  return pages.length;
}
