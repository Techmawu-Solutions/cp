"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, MessageSquarePlus, MousePointer2, Trash2, X } from "lucide-react";
import { submissionFile } from "@/components/assessment/submission-file";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { imageBackground, openPdf, pdfBackgrounds } from "@/components/classroom/pdf-import";
import { markableKind, numberMarks, saveDocumentMarks } from "@/lib/document-marks";
import { uid } from "@/lib/helpers";
import type { DocumentMark, PageBackground, Submission } from "@/lib/types";
import { cn } from "@/lib/utils";

type Tool = "select" | "comment" | "tick" | "cross";
/** Documents longer than this are marked on their first pages only. */
const MAX_PAGES = 40;
/** A drag shorter than this (a share of the page) is a click: a spot, not an area. */
const MIN_AREA = 0.015;

type Drag = { page: number; x0: number; y0: number; x1: number; y1: number };

/**
 * The student's PDF or picture with the teacher's marks on it: comments on a spot
 * or an area, ticks and crosses. Teachers mark; students read the marks once the
 * work is graded (spec section 37.2). On the server the page gives the file's
 * address (`file`) and where the marks go (`onSave`); the demo keeps both in the browser.
 */
export function DocumentMarker({ submission, editable, open, onOpenChange, file, onSave }: { submission: Submission; editable: boolean; open: boolean; onOpenChange: (open: boolean) => void; file?: () => Promise<{ url: string; name: string }>; onSave?: (marks: DocumentMark[]) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="flex h-[94dvh] w-[calc(100vw-1rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(1200px,calc(100vw-2rem))]">
        {open && <Marker submission={submission} editable={editable} onClose={() => onOpenChange(false)} file={file} onSave={onSave} />}
      </DialogContent>
    </Dialog>
  );
}

function Marker({ submission, editable, onClose, file: load, onSave }: { submission: Submission; editable: boolean; onClose: () => void; file?: () => Promise<{ url: string; name: string }>; onSave?: (marks: DocumentMark[]) => void }) {
  const [pages, setPages] = useState<PageBackground[] | null>(null);
  const [name, setName] = useState(submission.fileName ?? "");
  const [failed, setFailed] = useState<string | null>(null);
  const [marks, setMarks] = useState<DocumentMark[]>(submission.marks ?? []);
  const [tool, setTool] = useState<Tool>(editable ? "comment" : "select");
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [cut, setCut] = useState(0);

  // Loads the file and draws its pages.
  useEffect(() => {
    let stop = false;
    void (async () => {
      try {
        const file = await (load ?? (() => submissionFile(submission)))();
        if (stop) return;
        setName(file.name);
        const kind = markableKind(file.name);
        if (!kind) return setFailed("Comments on the document work for PDFs and pictures. Open this file to read it, and use the feedback box for your comments.");
        if (kind === "image") {
          const page = await imageBackground(file.url, file.name);
          if (!stop) setPages([page]);
          return;
        }
        const doc = await openPdf(file.url);
        const last = Math.min(doc.numPages, MAX_PAGES);
        const out = await pdfBackgrounds(doc, { from: 1, to: last, split: false, name: file.name });
        if (stop) return;
        setCut(doc.numPages - last);
        setPages(out);
      } catch {
        if (!stop) setFailed("This file couldn't be opened for marking.");
      }
    })();
    return () => {
      stop = true;
    };
  }, [submission, load]);

  const commit = (next: DocumentMark[]) => {
    setMarks(next);
    if (editable) (onSave ?? ((m: DocumentMark[]) => saveDocumentMarks(submission, m)))(next);
  };
  const numbers = numberMarks(marks);
  const comments = marks.filter((m) => m.kind === "comment").sort((a, b) => numbers.get(a.id)! - numbers.get(b.id)!);
  const ticks = marks.filter((m) => m.kind === "tick").length;
  const crosses = marks.filter((m) => m.kind === "cross").length;

  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const add = (mark: Omit<DocumentMark, "id" | "createdAt">) => {
    const m: DocumentMark = { ...mark, id: uid("mark"), createdAt: new Date().toISOString() };
    // An empty comment is only kept while it is being written.
    commit([...marks.filter((x) => x.kind !== "comment" || x.text?.trim()), m]);
    if (m.kind === "comment") {
      setSelected(m.id);
      requestAnimationFrame(() => document.getElementById(`mark-text-${m.id}`)?.focus());
    }
  };
  const remove = (id: string) => commit(marks.filter((m) => m.id !== id));
  const show = (m: DocumentMark) => {
    setSelected(m.id);
    document.getElementById(`mark-${m.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  const close = () => {
    // Comments left empty are dropped.
    if (editable && marks.some((m) => m.kind === "comment" && !m.text?.trim())) commit(marks.filter((m) => m.kind !== "comment" || m.text?.trim()));
    onClose();
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate" data-no-translate>
            {name || "Submission"}
          </DialogTitle>
          <DialogDescription>{editable ? "Click the document to comment on a spot, or drag across an area. The student sees your marks once the work is graded." : "Your teacher's comments on your work."}</DialogDescription>
        </div>
        {editable && (
          <ToggleGroup value={[tool]} onValueChange={(v) => v[0] && setTool(v[0] as Tool)} variant="outline" size="sm" aria-label="Marking tool">
            <ToggleGroupItem value="select" aria-label="Select" title="Select">
              <MousePointer2 />
            </ToggleGroupItem>
            <ToggleGroupItem value="comment" aria-label="Comment" title="Comment">
              <MessageSquarePlus /> <span className="hidden sm:inline">Comment</span>
            </ToggleGroupItem>
            <ToggleGroupItem value="tick" aria-label="Tick" title="Tick">
              <Check className="text-emerald-600" />
            </ToggleGroupItem>
            <ToggleGroupItem value="cross" aria-label="Cross" title="Cross">
              <X className="text-red-600" />
            </ToggleGroupItem>
          </ToggleGroup>
        )}
        <Button onClick={close}>{editable ? "Done" : "Close"}</Button>
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-[1fr_auto] md:grid-cols-[1fr_320px] md:grid-rows-1">
        {/* The document */}
        <div className="min-h-0 overflow-y-auto bg-muted/60 p-3 sm:p-5">
          {failed ? (
            <p className="mx-auto max-w-md rounded-lg border bg-background p-4 text-center text-sm text-muted-foreground">{failed}</p>
          ) : !pages ? (
            <p className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Opening the document…
            </p>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {pages.map((p, i) => {
                const page = i + 1;
                const live = drag?.page === page ? drag : null;
                return (
                  <section key={i} aria-label={`Page ${page}`}>
                    <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
                      <span>Page {page}</span>
                      {editable && (
                        <button type="button" className="text-primary hover:underline" onClick={() => add({ page, x: 0.04, y: 0.02, kind: "comment" })}>
                          Comment on this page
                        </button>
                      )}
                    </div>
                    <div
                      className={cn("relative touch-none overflow-hidden bg-white shadow-sm ring-1 ring-border select-none", editable && tool !== "select" && "cursor-crosshair")}
                      style={{ aspectRatio: `${p.w} / ${p.h}` }}
                      onPointerDown={(e) => {
                        if (!editable || tool === "select" || e.button !== 0 || (e.target as HTMLElement).closest("[data-mark]")) return;
                        const { x, y } = at(e);
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDrag({ page, x0: x, y0: y, x1: x, y1: y });
                      }}
                      onPointerMove={(e) => {
                        if (!drag || drag.page !== page) return;
                        const { x, y } = at(e);
                        setDrag({ ...drag, x1: x, y1: y });
                      }}
                      onPointerUp={() => {
                        if (!drag || drag.page !== page) return;
                        setDrag(null);
                        const w = Math.abs(drag.x1 - drag.x0);
                        const h = Math.abs(drag.y1 - drag.y0);
                        if (tool === "comment" && (w > MIN_AREA || h > MIN_AREA)) add({ page, x: Math.min(drag.x0, drag.x1), y: Math.min(drag.y0, drag.y1), w, h, kind: "comment" });
                        else add({ page, x: drag.x1, y: drag.y1, kind: tool === "tick" ? "tick" : tool === "cross" ? "cross" : "comment" });
                      }}
                      onPointerCancel={() => setDrag(null)}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- a rendered page held as a data URL */}
                      <img src={p.url} alt={`Page ${page} of the submission`} className="pointer-events-none absolute inset-0 size-full" draggable={false} />
                      {live && tool === "comment" && <span className="absolute border-2 border-dashed border-amber-500 bg-amber-300/20" style={{ left: `${Math.min(live.x0, live.x1) * 100}%`, top: `${Math.min(live.y0, live.y1) * 100}%`, width: `${Math.abs(live.x1 - live.x0) * 100}%`, height: `${Math.abs(live.y1 - live.y0) * 100}%` }} />}
                      {marks
                        .filter((m) => m.page === page)
                        .map((m) => (
                          <MarkOnPage key={m.id} mark={m} n={numbers.get(m.id)} selected={selected === m.id} editable={editable} onSelect={() => show(m)} onRemove={() => remove(m.id)} />
                        ))}
                    </div>
                  </section>
                );
              })}
              {cut > 0 && <p className="text-center text-xs text-muted-foreground">{`Only the first ${MAX_PAGES} pages can be marked here.`}</p>}
            </div>
          )}
        </div>

        {/* The comments */}
        <div className="max-h-[38dvh] min-h-0 overflow-y-auto border-t bg-background p-3 md:max-h-none md:border-t-0 md:border-l">
          <p className="mb-2 flex items-baseline justify-between text-sm font-semibold">
            <span>Comments</span>
            <span className="text-xs font-normal text-muted-foreground">
              {ticks > 0 && (
                <span className="mr-2 inline-flex items-center gap-0.5">
                  <Check className="size-3.5 text-emerald-600" aria-label="Ticks" /> {ticks}
                </span>
              )}
              {crosses > 0 && (
                <span className="inline-flex items-center gap-0.5">
                  <X className="size-3.5 text-red-600" aria-label="Crosses" /> {crosses}
                </span>
              )}
            </span>
          </p>
          {comments.length === 0 && <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">{editable ? "No comments yet. Click the document where you want to comment." : "No written comments on the document."}</p>}
          <ol className="space-y-2">
            {comments.map((m) => (
              <li key={m.id} className={cn("rounded-lg border p-2.5 transition-colors", selected === m.id && "border-amber-500 bg-amber-50 dark:bg-amber-500/10")} onClick={() => show(m)}>
                <p className="mb-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="flex size-5 items-center justify-center rounded-full bg-amber-500 text-[11px] font-semibold text-white">{numbers.get(m.id)}</span>
                  Page {m.page}
                  {m.w ? " · area" : ""}
                  {editable && (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="ml-auto"
                      onClick={(e) => {
                        e.stopPropagation();
                        remove(m.id);
                      }}
                      aria-label={`Delete comment ${numbers.get(m.id)}`}
                      title="Delete comment"
                    >
                      <Trash2 />
                    </Button>
                  )}
                </p>
                {editable ? (
                  <Textarea
                    id={`mark-text-${m.id}`}
                    aria-label={`Comment ${numbers.get(m.id)}`}
                    rows={2}
                    maxLength={1000}
                    placeholder="Write your comment"
                    defaultValue={m.text ?? ""}
                    onFocus={() => setSelected(m.id)}
                    onBlur={(e) => {
                      const text = e.target.value.trim();
                      if (text !== (m.text ?? "")) commit(marks.map((x) => (x.id === m.id ? { ...x, text } : x)));
                    }}
                  />
                ) : (
                  <p className="text-sm whitespace-pre-wrap" data-no-translate>
                    {m.text}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </>
  );
}

/** A mark drawn on the page: a numbered pin or box for a comment, or a tick or cross. */
function MarkOnPage({ mark, n, selected, editable, onSelect, onRemove }: { mark: DocumentMark; n: number | undefined; selected: boolean; editable: boolean; onSelect: () => void; onRemove: () => void }) {
  const pos = { left: `${mark.x * 100}%`, top: `${mark.y * 100}%` };
  if (mark.kind !== "comment") {
    const Icon = mark.kind === "tick" ? Check : X;
    return (
      <button
        type="button"
        id={`mark-${mark.id}`}
        data-mark
        className={cn("absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-0.5", mark.kind === "tick" ? "text-emerald-600" : "text-red-600", editable && "hover:bg-red-500/10")}
        style={pos}
        onClick={editable ? onRemove : undefined}
        aria-label={mark.kind === "tick" ? (editable ? "Tick (click to remove)" : "Tick") : editable ? "Cross (click to remove)" : "Cross"}
        title={editable ? "Click to remove" : undefined}
      >
        <Icon className="size-7 stroke-[3]" />
      </button>
    );
  }
  return (
    <>
      {mark.w && mark.h && <span className={cn("pointer-events-none absolute border-2 border-amber-500 bg-amber-300/25", selected && "ring-2 ring-amber-500/50")} style={{ ...pos, width: `${mark.w * 100}%`, height: `${mark.h * 100}%` }} />}
      <button
        type="button"
        id={`mark-${mark.id}`}
        data-mark
        onClick={onSelect}
        className={cn("absolute flex size-6 items-center justify-center rounded-full bg-amber-500 text-xs font-semibold text-white shadow ring-2 ring-white", !mark.w && "-translate-x-1/2 -translate-y-1/2", mark.w && "-translate-x-1/3 -translate-y-1/3", selected && "scale-125")}
        style={pos}
        aria-label={`Comment ${n}${mark.text ? `: ${mark.text}` : ""}`}
        title={mark.text}
      >
        {n}
      </button>
    </>
  );
}
