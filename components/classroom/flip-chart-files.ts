"use client";

import { useCallback } from "react";
import { boardCanvas, boardImage, prepareBackgrounds } from "@/components/classroom/board-paint";
import { pageHasContent } from "@/lib/board";
import { prepareBoardMath } from "@/components/classroom/board-math";
import { imagesToPdf } from "@/lib/pdf-images";
import { countryById, countryIdOf } from "@/lib/data/geography";
import { downloadBlob } from "@/lib/helpers";
import { translateText } from "@/lib/i18n/dom-translator";
import { fitText } from "@/lib/fit-text";
import { useTenant } from "@/lib/session";
import { usePlatformInfo } from "@/lib/sources/platform";
import type { BoardPage } from "@/lib/types";

/** Flip chart pages as images, formulas and documents included (spec section 32). Empty pages are skipped. */
export async function flipChartImages(pages: BoardPage[]): Promise<string[]> {
  const used = pages.filter(pageHasContent);
  await Promise.all([prepareBoardMath(used.flatMap((p) => p.strokes)), prepareBackgrounds(used.map((p) => p.background), used.flatMap((p) => p.strokes))]);
  return used.map((p) => boardImage(p.strokes, 1600, p.background));
}

/** What a flip chart PDF's footer says. The subject is left out when the flip chart has none. */
export interface PdfFooter {
  platform: string;
  country: string | null;
  subject: string | null;
}

const PAGE_W = 1600;
const BOARD_H = (PAGE_W * 9) / 16;
const FOOTER_H = 84;

const loadMark = () =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/brand/classroom-mark.png";
  });

/** The footer under a page: the logo and platform's name, the country and subject, and the page number. */
function paintFooter(g: CanvasRenderingContext2D, footer: PdfFooter, mark: HTMLImageElement | null, page: number, of: number) {
  const M = 40;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const middle = BOARD_H + FOOTER_H / 2;
  g.fillStyle = "#ffffff";
  g.fillRect(0, BOARD_H, PAGE_W, FOOTER_H);
  g.fillStyle = "#cbd5e1";
  g.fillRect(0, BOARD_H, PAGE_W, 2);
  g.textBaseline = "middle";
  if (mark) g.drawImage(mark, M, middle - 24, 48, 48);
  g.fillStyle = "#0f172a";
  g.font = `700 28px ${family}`;
  g.textAlign = "left";
  const measure = (s: string) => g.measureText(s).width;
  g.fillText(fitText(footer.platform, 360, measure), M + (mark ? 62 : 0), middle);
  g.fillStyle = "#475569";
  g.font = `400 26px ${family}`;
  g.textAlign = "center";
  g.fillText(fitText([footer.country, footer.subject].flatMap((s) => (s ? [translateText(s)] : [])).join(" · "), 640, measure), PAGE_W / 2, middle);
  g.textAlign = "right";
  g.fillText(translateText(`Page ${page} of ${of}`), PAGE_W - M, middle);
}

async function downloadFlipChartPdf(pages: BoardPage[], title: string, footer: PdfFooter) {
  const used = pages.filter(pageHasContent);
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const [mark] = await Promise.all([
    loadMark(),
    prepareBoardMath(used.flatMap((p) => p.strokes)),
    prepareBackgrounds(used.map((p) => p.background), used.flatMap((p) => p.strokes)),
    ...[`700 28px ${family}`, `400 26px ${family}`].map((f) => document.fonts.load(f).catch(() => [])),
  ]);
  const height = BOARD_H + FOOTER_H;
  const pdf = imagesToPdf(
    used.map((p, i) => {
      const c = document.createElement("canvas");
      c.width = PAGE_W;
      c.height = height;
      const g = c.getContext("2d")!;
      g.drawImage(boardCanvas(p.strokes, PAGE_W, p.background), 0, 0);
      paintFooter(g, footer, mark, i + 1, used.length);
      return { jpeg: c.toDataURL("image/jpeg", 0.92), width: PAGE_W, height };
    }),
  );
  downloadBlob(pdf, `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "flip-chart"}.pdf`);
  return used.length;
}

/**
 * Downloads a flip chart as a PDF, one page per whiteboard page, each with a
 * footer: the platform's name, the school's country and the flip chart's
 * subject (spec section 32). Answers how many pages it has.
 */
export function useFlipChartPdf() {
  const platform = usePlatformInfo().name;
  const { school } = useTenant();
  const country = school ? (countryById(countryIdOf(school))?.name ?? null) : null;
  return useCallback((pages: BoardPage[], title: string, subject: string | null | undefined) => downloadFlipChartPdf(pages, title, { platform, country, subject: subject ?? null }), [platform, country]);
}
