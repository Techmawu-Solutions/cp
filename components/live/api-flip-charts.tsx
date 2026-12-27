"use client";

import { useState } from "react";
import { BookPlus, Copy, FileDown, Loader2, MoreVertical, NotebookPen, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { PageThumb } from "@/components/classroom/page-thumb";
import { flipChartImages, useFlipChartPdf } from "@/components/classroom/flip-chart-files";
import { refused } from "@/components/live/api-live";
import { useApiCourses } from "@/lib/api/courses";
import { thumbPage, titledPages, useFlipChartActions, useFlipCharts, type ApiFlipChart } from "@/lib/api/flip-charts";
import { loadState } from "@/lib/sources/load";
import { useScope } from "@/lib/session";
import { fmtAgo } from "@/lib/helpers";
import type { BoardPage } from "@/lib/types";

/**
 * A teacher's saved flip charts on the server (spec section 32): look
 * through the pages, rename, duplicate, download as PDF, add to a course or
 * delete. They're opened in a live class from the whiteboard's Flip chart menu.
 */
export function ApiFlipChartLibrary() {
  const { query, charts } = useFlipCharts();
  const actions = useFlipChartActions();
  const downloadPdf = useFlipChartPdf();
  const [viewing, setViewing] = useState<ApiFlipChart | null>(null);
  const [renaming, setRenaming] = useState<ApiFlipChart | null>(null);
  const [toCourse, setToCourse] = useState<ApiFlipChart | null>(null);
  const [deleting, setDeleting] = useState<ApiFlipChart | null>(null);
  const state = loadState(true, query);
  if (state.pending || state.error) return <PageLoading state={state} />;

  if (charts.length === 0)
    return <EmptyState icon={NotebookPen} title="No saved flip charts yet" description="In a live class, open the whiteboard and choose Flip chart → Save. Saved flip charts can be opened again in any class, added to a course or downloaded as PDF." />;

  const download = async (c: ApiFlipChart) => {
    const id = toast.loading("Making the PDF…");
    try {
      const { pages } = await actions.open(c.id);
      const n = await downloadPdf(pages, c.title, c.subject?.name);
      toast.success(`Downloaded ${n} page${n === 1 ? "" : "s"} as PDF`, { id });
    } catch (e) {
      toast.dismiss(id);
      refused(e, "The PDF couldn't be made. Try again.");
    }
  };
  const duplicate = async (c: ApiFlipChart) => {
    try {
      await actions.duplicate(c.id);
      toast.success(`Copied “${c.title}”`);
    } catch (e) {
      refused(e, "It couldn't be copied. Try again.");
    }
  };

  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">Whiteboard pages you&apos;ve saved. Open one in a live class from the whiteboard&apos;s <strong>Flip chart</strong> menu — the pages stay editable.</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {charts.map((c) => {
          const thumb = thumbPage(c.first_page);
          return (
            <Card key={c.id} className="overflow-hidden pt-0">
              <button type="button" onClick={() => setViewing(c)} className="block border-b" aria-label={`View ${c.title}`}>
                <PageThumb strokes={thumb?.strokes ?? []} background={thumb?.background} />
              </button>
              <CardContent className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium" data-no-translate>
                    {c.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {c.page_count} page{c.page_count === 1 ? "" : "s"} · {c.subject?.name ?? "No subject"} · saved {c.updated_at ? fmtAgo(c.updated_at) : ""}
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label={`Actions for ${c.title}`} />}>
                    <MoreVertical />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem onClick={() => setViewing(c)}>
                      <NotebookPen /> View pages
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setRenaming(c)}>
                      <Pencil /> Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => void duplicate(c)}>
                      <Copy /> Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => void download(c)}>
                      <FileDown /> Download as PDF
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setToCourse(c)}>
                      <BookPlus /> Add to a course…
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(c)}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {viewing && <ViewDialog chart={viewing} onClose={() => setViewing(null)} />}
      {renaming && <RenameDialog chart={renaming} onClose={() => setRenaming(null)} />}
      {toCourse && <AddToCourseDialog chart={toCourse} onClose={() => setToCourse(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.title}”?`}
        description="The saved flip chart is removed. Pages already added to courses stay there."
        destructive
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await actions.remove(deleting.id);
            toast.message("Flip chart deleted");
          } catch (e) {
            refused(e, "It couldn't be deleted. Try again.");
          }
          setDeleting(null);
        }}
      />
    </>
  );
}

/** Every page, loaded when opened. */
function ViewDialog({ chart, onClose }: { chart: ApiFlipChart; onClose: () => void }) {
  const actions = useFlipChartActions();
  const loaded = useQuery({ queryKey: ["flip-chart-pages", chart.id, chart.updated_at], queryFn: () => actions.open(chart.id), gcTime: 0, retry: false });
  const pages: BoardPage[] | null = loaded.data?.pages ?? null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle data-no-translate>{chart.title}</DialogTitle>
          <DialogDescription>
            {chart.page_count} page{chart.page_count === 1 ? "" : "s"}. Open it in a live class from the whiteboard to present or keep editing.
          </DialogDescription>
        </DialogHeader>
        {loaded.error ? (
          <p className="py-8 text-sm text-muted-foreground">The pages couldn&apos;t be loaded. Close this and try again.</p>
        ) : pages ? (
          <div className="grid max-h-[65dvh] gap-3 overflow-y-auto sm:grid-cols-2">
            {pages.map((p, i) => (
              <figure key={p.id} className="overflow-hidden rounded-lg border">
                <PageThumb strokes={p.strokes} background={p.background} />
                <figcaption className="border-t px-2 py-1 text-xs text-muted-foreground">Page {i + 1}</figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading the pages…
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function RenameDialog({ chart, onClose }: { chart: ApiFlipChart; onClose: () => void }) {
  const actions = useFlipChartActions();
  const [title, setTitle] = useState(chart.title);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try {
      await actions.rename(chart.id, title);
      onClose();
    } catch (e) {
      refused(e, "It couldn't be renamed. Try again.");
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Rename flip chart</DialogTitle>
        </DialogHeader>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus maxLength={190} onKeyDown={(e) => e.key === "Enter" && void save()} aria-label="Name" />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!title.trim() || busy} onClick={() => void save()}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddToCourseDialog({ chart, onClose }: { chart: ApiFlipChart; onClose: () => void }) {
  const { schoolId, sessionId } = useScope();
  const courses = useApiCourses(schoolId, sessionId);
  const list = courses.data ?? [];
  const actions = useFlipChartActions();
  const [picked, setPicked] = useState<string | null>(null);
  const courseId = picked ?? list.find((c) => c.subject.id === chart.subject?.id)?.id ?? list[0]?.id ?? "";
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      const { pages } = await actions.open(chart.id);
      const images = await flipChartImages(pages);
      const n = await actions.addToCourse(courseId, titledPages(chart.title, images), "Whiteboard pages from a flip chart.");
      if (n) toast.success(`${n} page${n === 1 ? "" : "s"} added to the course`);
      else toast.message("No pages were added", { description: "The course needs a section first." });
      onClose();
    } catch (e) {
      refused(e, "The pages couldn't be added to the course. Try again.");
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Add “<span data-no-translate>{chart.title}</span>” to a course
          </DialogTitle>
          <DialogDescription>Each page is added as an image to the course&apos;s latest section, for students to look back at.</DialogDescription>
        </DialogHeader>
        {courses.isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : list.length ? (
          <AppSelect value={courseId} onChange={setPicked} options={list.map((c) => ({ value: c.id, label: `${c.class.name} — ${c.subject.name}` }))} aria-label="Course" />
        ) : (
          <p className="text-sm text-muted-foreground">You don&apos;t teach any courses this session.</p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!courseId || busy} onClick={() => void add()}>
            {busy ? <Loader2 className="animate-spin" /> : <BookPlus />} Add to course
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
