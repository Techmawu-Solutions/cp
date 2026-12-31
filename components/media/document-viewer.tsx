"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, FileWarning, Loader2, Maximize, Minimize, Presentation, Rows3, Smartphone, ZoomIn, ZoomOut } from "lucide-react";
import { useZoom } from "@/components/media/use-zoom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { Deck, standsFor } from "@/lib/deck";
import { documentKind } from "@/lib/document-kind";
import { fmtBytes } from "@/lib/helpers";
import { restrictElement } from "@/lib/safe-document";

export { documentKind };

/**
 * In-platform document viewer: PDFs (rendered page by page with pdf.js),
 * Word, Excel and PowerPoint files, images and text all open inside
 * Katon360 Classroom instead of the browser's viewer or a download. Downloading is
 * offered only when `allowDownload` is set; pages are drawn as images, so
 * students can't save or copy them from the viewer.
 */
export function DocumentViewer({ url, fileName, allowDownload, className, actions }: { url: string; fileName: string; allowDownload?: boolean; className?: string; actions?: React.ReactNode }) {
  const kind = documentKind(fileName || url);
  const frame = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const on = () => setFullscreen(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const toggleFullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : frame.current?.requestFullscreen?.());
  // Files open here by default; the user can choose a browser tab, or download to open in another app.
  const download = allowDownload ? (
    <>
      <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium hover:bg-muted" aria-label="Open in new tab" title="Open in a new browser tab">
        <ExternalLink className="size-3.5" /> <span className="hidden sm:inline">New tab</span>
      </a>
      <a href={url} download={fileName} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium hover:bg-muted" aria-label="Download" title="Download to open in another app">
        <Download className="size-3.5" /> <span className="hidden sm:inline">Download</span>
      </a>
    </>
  ) : null;
  const extras = (
    <>
      {download}
      <Button type="button" variant="ghost" size="icon-xs" onClick={toggleFullscreen} aria-label={fullscreen ? "Exit full screen" : "Full screen"} title={fullscreen ? "Exit full screen" : "Full screen"}>
        {fullscreen ? <Minimize /> : <Maximize />}
      </Button>
      {actions}
    </>
  );

  return (
    <div
      ref={frame}
      className={cn("flex flex-col overflow-hidden rounded-xl border bg-muted/40", fullscreen ? "h-dvh rounded-none" : "h-[78vh]", className)}
      onContextMenu={(e) => !allowDownload && e.preventDefault()}
    >
      {kind === "pdf" ? (
        <PdfView url={url} extras={extras} />
      ) : kind === "docx" ? (
        <DocxView url={url} fileName={fileName} extras={extras} />
      ) : kind === "pptx" ? (
        <PptxView key={url} url={url} fileName={fileName} canDownload={!!allowDownload} extras={extras} />
      ) : kind === "image" ? (
        <ImageView key={url} url={url} fileName={fileName} extras={extras} />
      ) : (
        <>
          <NameBar fileName={fileName}>{extras}</NameBar>
          <div className="min-h-0 flex-1 overflow-auto">
            {(kind === "sheet" || kind === "csv") && <SheetView url={url} csv={kind === "csv"} />}
            {kind === "text" && <TextView url={url} />}
            {kind === "unsupported" && <Unsupported fileName={fileName} canDownload={!!allowDownload} />}
          </div>
        </>
      )}
    </div>
  );
}

function NameBar({ fileName, children }: { fileName: string; children: React.ReactNode }) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 border-b bg-card px-3 text-sm">
      <span className="min-w-0 flex-1 truncate font-medium">{fileName}</span>
      {children}
    </div>
  );
}

type Zoom = ReturnType<typeof useZoom>;

/** Two fingers zoom the document, not the page around it (use-zoom.ts). */
const PINCH = "touch-pan-x touch-pan-y";

/** For those who can't pinch. On a phone the minus sign waits until there is something to undo. */
function ZoomButtons({ zoom, zoomTo }: Pick<Zoom, "zoom" | "zoomTo">) {
  return (
    <div className="flex shrink-0 items-center">
      <Button type="button" variant="ghost" size="icon-xs" disabled={zoom <= 1} onClick={() => zoomTo(zoom - 0.5)} aria-label="Zoom out" title="Zoom out" className={zoom <= 1 ? "max-sm:hidden" : undefined}>
        <ZoomOut />
      </Button>
      <span className="hidden min-w-11 text-center text-xs tabular-nums sm:inline">{Math.round(zoom * 100)}%</span>
      <Button type="button" variant="ghost" size="icon-xs" disabled={zoom >= 4} onClick={() => zoomTo(zoom + 0.5)} aria-label="Zoom in" title="Zoom in">
        <ZoomIn />
      </Button>
    </div>
  );
}

/** What is in it, laid out `width` wide and shown at `scale`: enlarging doesn't lay it out again. */
function Scaled({ area, body, width, scale, hidden, className, ...rest }: { area: RefObject<HTMLDivElement | null>; body: RefObject<HTMLDivElement | null>; width: number; scale: number } & React.ComponentProps<"div">) {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setHeight(el.offsetHeight));
    watch.observe(el);
    return () => watch.disconnect();
  }, [body]);
  return (
    <div ref={area} hidden={hidden} className="relative m-auto shrink-0" style={{ width: width * scale, height: height * scale }}>
      <div ref={body} {...rest} className={cn("absolute top-0 left-0 origin-top-left select-none", className)} style={{ width, transform: scale === 1 ? undefined : `scale(${scale})` }} />
    </div>
  );
}

function ImageView({ url, fileName, extras }: { url: string; fileName: string; extras: React.ReactNode }) {
  const { scroller, area, zoom, zoomTo } = useZoom();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // With the scrollbars, which come and go with the zoom.
    const watch = new ResizeObserver(() => setRoom({ width: el.offsetWidth - 32, height: el.offsetHeight - 32 }));
    watch.observe(el);
    return () => watch.disconnect();
  }, [scroller]);
  const fits = size ? Math.min(1, room.width / size.width, room.height / size.height) : 1;
  return (
    <>
      <NameBar fileName={fileName}>
        <ZoomButtons zoom={zoom} zoomTo={zoomTo} />
        {extras}
      </NameBar>
      <div ref={scroller} className={cn("flex min-h-0 flex-1 overflow-auto", PINCH)}>
        <div ref={area} className="m-auto shrink-0" style={size ? { width: size.width * fits * zoom, height: size.height * fits * zoom } : undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element -- user-uploaded file */}
          <img src={url} alt={fileName} draggable={false} className={size ? "block size-full" : "invisible"} onLoad={(e) => setSize({ width: e.currentTarget.naturalWidth || 300, height: e.currentTarget.naturalHeight || 150 })} />
        </div>
      </div>
    </>
  );
}

function Loading() {
  return (
    <div className="flex h-full min-h-40 items-center justify-center text-muted-foreground">
      <Loader2 className="size-6 animate-spin" />
    </div>
  );
}

function Failed({ message }: { message: string }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
      <FileWarning className="size-8" />
      {message}
    </div>
  );
}

function Unsupported({ fileName, canDownload }: { fileName: string; canDownload: boolean }) {
  return <Failed message={`${fileName} can't be previewed in the browser.${canDownload ? " Use Download to open it on your device." : " Ask your teacher to upload it as a PDF."}`} />;
}

/** Loads a file as bytes, tracking loading and error state. */
function useFileBytes(url: string) {
  const [state, setState] = useState<{ url: string; data?: ArrayBuffer; error?: boolean }>({ url });
  useEffect(() => {
    let live = true;
    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => live && setState({ url, data }))
      .catch(() => live && setState({ url, error: true }));
    return () => {
      live = false;
    };
  }, [url]);
  return state.url === url ? state : { url };
}

// ---------------------------------------------------------------- PDF

type PdfDoc = import("pdfjs-dist").PDFDocumentProxy;

function PdfView({ url, extras }: { url: string; extras: React.ReactNode }) {
  const [doc, setDoc] = useState<{ url: string; pdf?: PdfDoc; error?: boolean }>({ url });
  const [page, setPage] = useState(1);
  const { scroller, area, zoom, zoomTo } = useZoom({ min: 0.5, max: 3 });
  const [width, setWidth] = useState(0);

  useEffect(() => {
    let live = true;
    let loaded: PdfDoc | undefined;
    (async () => {
      try {
        // The legacy build supports older phone browsers still common among students.
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
        loaded = await pdfjs.getDocument({ url }).promise;
        if (live) setDoc({ url, pdf: loaded });
      } catch {
        if (live) setDoc({ url, error: true });
      }
    })();
    return () => {
      live = false;
      void loaded?.loadingTask.destroy();
    };
  }, [url]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [scroller]);

  const pdf = doc.url === url ? doc.pdf : undefined;
  const pages = pdf?.numPages ?? 0;
  const goTo = (n: number) => {
    const target = scroller.current?.querySelector(`[data-page="${n}"]`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    const nodes = [...el.querySelectorAll<HTMLElement>("[data-page]")];
    const current = nodes.find((n) => n.getBoundingClientRect().bottom > top + 40);
    if (current) setPage(Number(current.dataset.page));
  };

  return (
    <>
      <div className="flex h-10 shrink-0 items-center gap-1 overflow-x-auto border-b bg-card px-2 text-sm [scrollbar-width:none]">
        <Button type="button" variant="ghost" size="icon-xs" disabled={page <= 1} onClick={() => goTo(page - 1)} aria-label="Previous page">
          <ChevronLeft />
        </Button>
        <span className="min-w-12 shrink-0 text-center text-xs tabular-nums sm:min-w-16">{pages ? `${page} / ${pages}` : "…"}</span>
        <Button type="button" variant="ghost" size="icon-xs" disabled={page >= pages} onClick={() => goTo(page + 1)} aria-label="Next page">
          <ChevronRight />
        </Button>
        <span className="mx-1 h-5 w-px bg-border" />
        <Button type="button" variant="ghost" size="icon-xs" disabled={zoom <= 0.5} onClick={() => zoomTo(zoom - 0.25)} aria-label="Zoom out">
          <ZoomOut />
        </Button>
        <button type="button" className="min-w-11 shrink-0 rounded px-1 text-xs tabular-nums hover:bg-muted" onClick={() => zoomTo(1)} title="Fit to width">
          {Math.round(zoom * 100)}%
        </button>
        <Button type="button" variant="ghost" size="icon-xs" disabled={zoom >= 3} onClick={() => zoomTo(zoom + 0.25)} aria-label="Zoom in">
          <ZoomIn />
        </Button>
        <span className="flex-1" />
        {extras}
      </div>
      <div ref={scroller} onScroll={onScroll} className={cn("min-h-0 flex-1 overflow-auto", PINCH)}>
        {doc.url === url && doc.error ? (
          <Failed message="This PDF couldn't be opened." />
        ) : !pdf || !width ? (
          <Loading />
        ) : (
          <div ref={area} className="mx-auto flex w-fit flex-col items-center gap-3 p-3">
            {Array.from({ length: pages }, (_, i) => (
              <PdfPage key={i} pdf={pdf} n={i + 1} width={Math.max(200, (width - 24) * zoom)} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

/** One PDF page, rendered to a canvas when it scrolls near the viewport. */
function PdfPage({ pdf, n, width }: { pdf: PdfDoc; n: number; width: number }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(1.414);
  const [visible, setVisible] = useState(n <= 2);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setVisible(true), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let task: { cancel: () => void } | undefined;
    let live = true;
    (async () => {
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      if (!live) return;
      setRatio(base.height / base.width);
      const dpr = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale: (width / base.width) * dpr });
      const c = canvas.current;
      if (!c) return;
      c.width = viewport.width;
      c.height = viewport.height;
      const t = page.render({ canvas: c, viewport });
      task = t;
      await t.promise.catch(() => {});
    })();
    return () => {
      live = false;
      task?.cancel();
    };
  }, [pdf, n, width, visible]);

  return (
    <div ref={box} data-page={n} className="bg-white shadow-sm" style={{ width, height: width * ratio }}>
      <canvas ref={canvas} className="block size-full select-none" aria-label={`Page ${n}`} />
    </div>
  );
}

// ---------------------------------------------------------------- Office & text

/** Below this share of a page's width, its words are too small to read when the whole page is shown. */
const READABLE = 0.7;

/**
 * A Word document. Its pages are as wide as paper: on a screen a little narrower they are made smaller to
 * fit, and on a phone the text is laid out again to the width of the screen, with whole pages a button away.
 */
function DocxView({ url, fileName, extras }: { url: string; fileName: string; extras: React.ReactNode }) {
  const file = useFileBytes(url);
  const body = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  const [width, setWidth] = useState(0);
  const [pageWidth, setPageWidth] = useState(0);
  const [wholePages, setWholePages] = useState(false);
  const { scroller, area, zoom, zoomTo, resetZoom } = useZoom();

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setWidth(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, [scroller]);

  useEffect(() => {
    if (!file.data || !body.current) return;
    const el = body.current;
    let live = true;
    import("docx-preview")
      .then(({ renderAsync, defaultOptions }) => {
        // Before anything the file made is on the page.
        const h = (made: Parameters<typeof defaultOptions.h>[0]) => {
          const node = defaultOptions.h(made);
          restrictElement(node);
          return node;
        };
        return renderAsync(file.data, el, undefined, { inWrapper: true, ignoreLastRenderedPageBreak: true, className: "docx", h });
      })
      .then(() => live && setPageWidth(widestPage(el)))
      .catch(() => live && setError(true));
    return () => {
      live = false;
      el.innerHTML = "";
    };
  }, [file.data]);

  const fits = pageWidth && width ? (width - PAGE_EDGE * 2) / pageWidth : 1;
  const narrow = fits < READABLE;
  const reading = narrow && !wholePages;
  return (
    <>
      <NameBar fileName={fileName}>
        {narrow && !error && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => {
              setWholePages((w) => !w);
              resetZoom();
            }}
            aria-label={wholePages ? "Fit the text to the screen" : "Show whole pages"}
            title={wholePages ? "Fit the text to the screen" : "Show whole pages"}
          >
            {wholePages ? <Smartphone /> : <FileText />}
          </Button>
        )}
        {!error && <ZoomButtons zoom={zoom} zoomTo={zoomTo} />}
        {extras}
      </NameBar>
      <div ref={scroller} className={cn("min-h-0 flex-1 overflow-auto", PINCH)}>
        {file.error || error ? (
          <Failed message="This Word document couldn't be opened." />
        ) : (
          <>
            {!pageWidth && <Loading />}
            <Scaled
              area={area}
              body={body}
              width={reading || !pageWidth ? width : pageWidth + PAGE_EDGE * 2}
              scale={(reading ? 1 : Math.min(1, fits)) * zoom}
              data-reading={reading || undefined}
              className={cn(
                "docx-host [&_.docx-wrapper]:bg-transparent! [&_.docx-wrapper]:p-4!",
                // "!" because the library's own styles come after ours. Centred with margins: centring in the wrapper would push a wide page off the left edge, where nobody can scroll to it.
                "[&_.docx-wrapper]:items-stretch! [&_.docx-wrapper>section.docx]:mx-auto!",
                reading &&
                  "[&_.docx-wrapper]:p-0! [&_.docx-wrapper>section.docx]:mb-2! [&_.docx-wrapper>section.docx]:min-h-0! [&_.docx-wrapper>section.docx]:w-full! [&_.docx-wrapper>section.docx]:overflow-x-auto! [&_.docx-wrapper>section.docx]:px-4! [&_.docx-wrapper>section.docx]:py-5! [&_article]:columns-1! [&_div:has(>img)]:h-auto! [&_div:has(>img)]:max-w-full! [&_img]:h-auto! [&_img]:max-w-full! [&_table]:max-w-full!",
              )}
            />
          </>
        )}
      </div>
    </>
  );
}

/** The grey edge beside a page, in pixels. */
const PAGE_EDGE = 16;

function widestPage(el: HTMLElement): number {
  // As the file gives it, so it is the same whichever way the document is being shown.
  const points = [...el.querySelectorAll<HTMLElement>("section.docx")].map((page) => parseFloat(page.style.width) || 0);
  return (Math.max(1, ...points) * 96) / 72;
}

/** A presentation, opened without its pictures; each is fetched when its slide comes near (lib/deck.ts). */
function useDeck(url: string) {
  const [state, setState] = useState<{ url: string; deck?: Deck; error?: boolean }>({ url });
  useEffect(() => {
    let live = true;
    let opened: Deck | undefined;
    // What draws the slides, fetched while the file is.
    void import("pptx-preview").catch(() => {});
    Deck.open(url)
      .then((deck) => {
        opened = deck;
        if (live) setState({ url, deck });
        else deck.close();
      })
      .catch(() => live && setState({ url, error: true }));
    return () => {
      live = false;
      opened?.close();
    };
  }, [url]);
  return state.url === url ? state : { url };
}

/** Space around the slides (`p-2` below). */
const SLIDE_EDGE = 8;

/** What uses the arrow keys itself. */
const OWN_ARROWS = "input, textarea, select, [contenteditable=true], video, audio, [role=slider], [role=tab], [role=menu], [role=radio], [role=listbox]";

/**
 * PowerPoint slides drawn in the browser (pptx-preview), one at a time as in a slide show, or all of them
 * one under another: nothing to install and no download needed.
 */
function PptxView({ url, fileName, canDownload, extras }: { url: string; fileName: string; canDownload: boolean; extras: React.ReactNode }) {
  const { deck, error } = useDeck(url);
  const id = useId();
  const body = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  // Kept per file, so a deck that failed doesn't block the next one opened in the same viewer.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [all, setAll] = useState(false);
  /** The slide shown, or at the top of the list: kept when the view or its size changes. */
  const [at, setAt] = useState(0);
  const place = useRef(0);
  const drawing = useRef<{ host: HTMLElement; show: (slide: number) => void; end: () => void } | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const { scroller, area, zoom, zoomTo, resetZoom } = useZoom();
  const failed = error || failedUrl === url;
  const ratio = deck?.ratio ?? 16 / 9;

  // A slide on its own fits the viewer; in the list slides fill its width. Drawn again when the size changes (full screen).
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => {
      // The list always has its scrollbar. A slide on its own has one only when it is zoomed, which mustn't draw it again.
      const next = all
        ? Math.max(200, Math.floor(el.clientWidth - SLIDE_EDGE * 2))
        : Math.max(200, Math.floor(Math.min(el.offsetWidth - SLIDE_EDGE * 2, (el.offsetHeight - SLIDE_EDGE * 2) * ratio)));
      // A little more room isn't worth drawing them again; any less would cut them off.
      setWidth((w) => (next < w || next - w > 48 ? next : w));
    };
    measure();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watch = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(measure, 250);
    });
    watch.observe(el);
    return () => {
      clearTimeout(timer);
      watch.disconnect();
    };
  }, [all, ratio, scroller]);

  /** Scrolls the list to the slide kept in `place`. */
  const toPlace = useCallback(() => {
    const el = scroller.current;
    const slide = drawing.current && slidesIn(drawing.current.host)[place.current];
    if (el && slide) el.scrollBy(0, slide.getBoundingClientRect().top - el.getBoundingClientRect().top - SLIDE_EDGE);
  }, [scroller]);

  useEffect(() => {
    if (!deck || !body.current || width === 0) return;
    // Drawn out of sight: the slides already shown stay until the new ones are ready.
    const host = document.createElement("div");
    host.className = "invisible absolute inset-0 overflow-hidden";
    body.current.appendChild(host);
    let viewer: { destroy: () => void } | null = null;
    let pictures: ReturnType<typeof fillPictures> | undefined;
    let live = true;
    const end = () => {
      pictures?.stop();
      viewer?.destroy();
      host.remove();
    };
    import("pptx-preview")
      .then(({ init }) => {
        if (!live) return;
        const v = init(host, { width, height: Math.round(width / deck.ratio), mode: "list" });
        viewer = v;
        return v.preview(deck.file.slice(0)).then((read) => {
          if (!live) return;
          // Some decks parse to nothing without an error; say so rather than show a blank page.
          if (!(read as { slides?: unknown[] } | undefined)?.slides?.length) return setFailedUrl(url);
          pictures = fillPictures(host, deck, (read as { medias?: Record<string, string> }).medias ?? {});
          drawing.current?.end();
          host.className = "";
          drawing.current = { host, show: pictures.show, end };
          setCount(slidesIn(host).length);
          pictures.show(place.current);
          toPlace();
        });
      })
      .catch(() => live && setFailedUrl(url));
    return () => {
      live = false;
      if (drawing.current?.host !== host) end();
    };
  }, [deck, width, url, toPlace]);

  useEffect(
    () => () => {
      drawing.current?.end();
      drawing.current = null;
    },
    [],
  );

  useLayoutEffect(() => {
    if (all) toPlace();
  }, [all, toPlace]);

  const go = useCallback(
    (by: 1 | -1) => {
      const next = place.current + by;
      if (!drawing.current || next < 0 || next >= count) return;
      slidesIn(drawing.current.host)[place.current]?.querySelectorAll<HTMLMediaElement>("video, audio").forEach((player) => player.pause());
      place.current = next;
      setAt(next);
      resetZoom();
      drawing.current.show(next);
    },
    [count, resetZoom],
  );

  // Arrow keys, and Page Up and Page Down, which a presenter's remote sends.
  useEffect(() => {
    if (all || !count) return;
    const onKey = (e: KeyboardEvent) => {
      const by = e.key === "ArrowRight" || e.key === "PageDown" ? 1 : e.key === "ArrowLeft" || e.key === "PageUp" ? -1 : 0;
      if (!by || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !(e.target instanceof Element)) return;
      const around = scroller.current?.closest("[role=dialog]") ?? scroller.current?.parentElement;
      if (e.target !== document.body && (!around?.contains(e.target) || e.target.closest(OWN_ARROWS))) return;
      e.preventDefault();
      go(by);
    };
    // On the way down: a dialog keeps the arrow keys pressed inside it to itself.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [all, count, go, scroller]);

  const onTouchStart = (e: React.TouchEvent) => {
    const finger = e.touches[0]!;
    // Two fingers zoom, and on a zoomed slide one finger moves around it.
    const swipes = !all && zoom === 1 && e.touches.length === 1 && (window.visualViewport?.scale ?? 1) < 1.05 && !(e.target as Element).closest(OWN_ARROWS);
    touch.current = swipes ? { x: finger.clientX, y: finger.clientY } : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const from = touch.current;
    const finger = e.changedTouches[0];
    touch.current = null;
    if (!from || !finger) return;
    const x = finger.clientX - from.x;
    if (Math.abs(x) > 50 && Math.abs(x) > 1.5 * Math.abs(finger.clientY - from.y)) go(x < 0 ? 1 : -1);
  };

  const onScroll = () => {
    const el = scroller.current;
    if (!all || !el || !drawing.current) return;
    const top = el.getBoundingClientRect().top;
    const first = slidesIn(drawing.current.host).findIndex((slide) => slide.getBoundingClientRect().bottom > top + 40);
    if (first < 0) return;
    place.current = first;
    setAt(first);
  };

  const steps = (small: boolean) => (
    <>
      <Button type="button" variant={small ? "ghost" : "outline"} size={small ? "icon-xs" : "default"} disabled={at <= 0} onClick={() => go(-1)} aria-label="Previous slide" title="Previous slide" className={small ? undefined : "h-9 w-16"}>
        <ChevronLeft />
      </Button>
      <span className="min-w-14 shrink-0 text-center text-sm tabular-nums">{count ? `${at + 1} / ${count}` : "…"}</span>
      <Button type="button" variant={small ? "ghost" : "outline"} size={small ? "icon-xs" : "default"} disabled={at >= count - 1} onClick={() => go(1)} aria-label="Next slide" title="Next slide" className={small ? undefined : "h-9 w-16"}>
        <ChevronRight />
      </Button>
    </>
  );

  return (
    <>
      <NameBar fileName={fileName}>
        {/* A phone on its side has no height to spare for the bar below. */}
        {!all && !failed && <div className="hidden items-center [@media(max-height:500px)]:flex">{steps(true)}</div>}
        {count > 1 && !failed && (
          <Button type="button" variant="ghost" size="xs" className="h-7 gap-1 px-2 max-sm:w-7 max-sm:px-0" onClick={() => {
              setAll((a) => !a);
              resetZoom();
            }} aria-label={all ? "One slide at a time" : "Show all slides"} title={all ? "One slide at a time" : "Show all slides"}>
            {all ? <Presentation className="size-3.5" /> : <Rows3 className="size-3.5" />} <span className="hidden sm:inline">{all ? "One slide" : "All slides"}</span>
          </Button>
        )}
        {!failed && <ZoomButtons zoom={zoom} zoomTo={zoomTo} />}
        {extras}
      </NameBar>
      <div ref={scroller} onScroll={onScroll} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className={cn("relative min-h-0 flex-1", PINCH, !failed && "flex", all ? "overflow-x-auto overflow-y-scroll" : "overflow-auto")}>
        {failed && <Failed message={`This presentation couldn't be opened.${canDownload ? " You can still download it." : ""}`} />}
        {!failed && !count && (
          <div className="absolute inset-0">
            <Loading />
          </div>
        )}
        {!all && <style>{`[data-deck="${id}"] .pptx-preview-wrapper > :not(:nth-child(${at + 1})) { display: none }`}</style>}
        <Scaled
          area={area}
          body={body}
          width={width + SLIDE_EDGE * 2}
          scale={zoom}
          data-deck={id}
          hidden={failed}
          className={cn(
            "pptx-host p-2 [&_.pptx-preview-wrapper]:mx-auto [&_.pptx-preview-wrapper]:!h-auto [&_.pptx-preview-wrapper]:!bg-transparent",
            !all && "[&_.pptx-preview-slide-wrapper]:!my-0",
          )}
        />
      </div>
      {!all && !failed && <div className="flex h-13 shrink-0 items-center justify-center gap-3 border-t bg-card [@media(max-height:500px)]:hidden">{steps(false)}</div>}
    </>
  );
}

const slidesIn = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>(".pptx-preview-wrapper > *")];

/** Puts the real pictures in the drawn slides: those on screen first, then the rest in order. Videos and sounds wait to be asked for. */
function fillPictures(host: HTMLElement, deck: Deck, medias: Record<string, string>): { stop: () => void; show: (slide: number) => void } {
  let live = true;
  const slides = new Map<Element, { name: string; show: (address: string) => void; box?: HTMLElement }[]>();
  for (const slide of slidesIn(host)) {
    const pictures: { name: string; show: (address: string) => void; box?: HTMLElement }[] = [];
    for (const el of slide.querySelectorAll<HTMLElement | SVGImageElement>("img, image, .slide-background")) {
      const isImg = el instanceof HTMLImageElement;
      const name = standsFor(isImg ? el.src : el instanceof SVGImageElement ? el.getAttribute("href") : el.style.backgroundImage);
      if (!name || deck.sizeOf(name) === null) continue;
      if (isImg) {
        el.classList.add("bg-muted", "animate-pulse");
        pictures.push({ name, box: el, show: (address) => (el.src = address) });
      } else if (el instanceof SVGImageElement) pictures.push({ name, show: (address) => el.setAttribute("href", address) });
      else pictures.push({ name, show: (address) => (el.style.backgroundImage = `url("${address}")`) });
    }
    slides.set(slide, pictures);
    for (const player of slide.querySelectorAll<HTMLMediaElement>("video, audio")) offerMedia(player, deck, medias);
  }
  const fill = (slide: Element, first: boolean) => {
    const pictures = slides.get(slide) ?? [];
    // Each one asked for first goes before the last, so the slide's first picture is asked for last.
    for (const picture of first ? [...pictures].reverse() : pictures) {
      deck
        .address(picture.name, first)
        .then((address) => {
          if (!live) return;
          picture.show(address);
          picture.box?.classList.remove("bg-muted", "animate-pulse");
        })
        // It stays grey, and is tried again the next time its slide comes near.
        .catch(() => picture.box?.classList.remove("animate-pulse"));
    }
  };
  const near = new IntersectionObserver((seen) => [...seen].reverse().forEach((s) => s.isIntersecting && fill(s.target, true)), { rootMargin: "300px" });
  slides.forEach((_, slide) => near.observe(slide));
  // After the slides on screen have asked, so theirs come first.
  const rest = setTimeout(() => slides.forEach((_, slide) => fill(slide, false)), 1000);
  return {
    stop: () => {
      live = false;
      clearTimeout(rest);
      near.disconnect();
    },
    // The one after it is fetched next, so it is ready when they move on.
    show: (at) => {
      const order = [...slides.keys()];
      for (const slide of [order[at + 1], order[at]]) if (slide) fill(slide, true);
    },
  };
}

/** A video in a slide can be larger than everything else, so it is fetched when someone presses play. */
function offerMedia(player: HTMLMediaElement, deck: Deck, medias: Record<string, string>): void {
  const name = Object.keys(medias).find((key) => medias[key] === player.src);
  const size = name ? deck.sizeOf(name) : null;
  if (!name || size === null) return;
  player.removeAttribute("src");
  player.hidden = true;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "absolute z-10 h-9 -translate-x-1/2 -translate-y-1/2 rounded-md bg-primary px-3 text-sm font-medium whitespace-nowrap text-primary-foreground disabled:opacity-80";
  // The box around it has no size of its own; its picture does.
  const picture = player.parentElement?.querySelector("img");
  button.style.left = `${(picture?.width ?? 0) / 2}px`;
  button.style.top = `${(picture?.height ?? 0) / 2}px`;
  const label = player instanceof HTMLVideoElement ? `Play the video (${fmtBytes(size)})` : `Play the sound (${fmtBytes(size)})`;
  button.textContent = label;
  button.onclick = () => {
    button.disabled = true;
    button.textContent = "Loading…";
    deck
      .address(name, true)
      .then((address) => {
        player.src = address;
        player.hidden = false;
        button.remove();
        void player.play().catch(() => {});
      })
      .catch(() => {
        button.disabled = false;
        button.textContent = label;
      });
  };
  player.parentElement?.append(button);
}

function SheetView({ url, csv }: { url: string; csv: boolean }) {
  const file = useFileBytes(url);
  const [sheets, setSheets] = useState<{ name: string; rows: string[][] }[] | null>(null);
  const [active, setActive] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!file.data) return;
    const data = file.data;
    (async () => {
      if (csv) {
        const Papa = (await import("papaparse")).default;
        const parsed = Papa.parse<string[]>(new TextDecoder().decode(data), { skipEmptyLines: true });
        setSheets([{ name: "Sheet 1", rows: parsed.data }]);
      } else {
        const { default: readXlsxFile } = await import("read-excel-file/browser");
        const all = await readXlsxFile(new Blob([data]));
        setSheets(all.map((s) => ({ name: s.sheet, rows: s.data.map((r) => r.map((c) => (c == null ? "" : c instanceof Date ? c.toLocaleDateString() : String(c)))) })));
      }
    })().catch(() => setError(true));
  }, [file.data, csv]);
  if (file.error || error) return <Failed message="This spreadsheet couldn't be opened." />;
  if (!sheets) return <Loading />;
  const sheet = sheets[active] ?? sheets[0];
  return (
    <div className="flex h-full flex-col">
      {sheets.length > 1 && (
        <div className="flex shrink-0 gap-1 overflow-x-auto border-b bg-card px-2 py-1">
          {sheets.map((s, i) => (
            <button key={s.name} type="button" onClick={() => setActive(i)} className={cn("rounded px-2 py-1 text-xs whitespace-nowrap", i === active ? "bg-primary/10 font-medium text-primary" : "hover:bg-muted")}>
              {s.name}
            </button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto bg-card">
        <table className="border-collapse text-xs">
          <tbody>
            {sheet?.rows.map((r, i) => (
              <tr key={i} className={i === 0 ? "bg-muted font-medium" : undefined}>
                <td className="sticky left-0 border bg-muted px-2 text-right text-muted-foreground tabular-nums">{i + 1}</td>
                {r.map((c, j) => (
                  <td key={j} className="border px-2 py-1 whitespace-nowrap">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TextView({ url }: { url: string }) {
  const file = useFileBytes(url);
  if (file.error) return <Failed message="This file couldn't be opened." />;
  if (!file.data) return <Loading />;
  return <pre className="p-4 font-mono text-sm whitespace-pre-wrap">{new TextDecoder().decode(file.data)}</pre>;
}
