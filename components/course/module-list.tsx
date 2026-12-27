"use client";

import { OUTCOME_LABEL, fromLines, isLesson, outcomeStatus, toLines } from "@/lib/outcomes";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronDown, ChevronsDownUp, ChevronsUpDown, Eye, EyeOff, FolderInput, GripVertical, ListVideo, MoreHorizontal, Pencil, Plus, Target, Trash2 } from "lucide-react";
import { parseVideoUrl } from "@/lib/interactive-video/engine";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RichText } from "@/components/common/rich-text";
import { RichTextEditor } from "@/components/common/rich-text-editor";
import { useDragDrop } from "@/components/common/use-drag-drop";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/common/empty-state";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { CONTENT_META, contentMeta } from "@/components/course/content-meta";
import { PageLoading } from "@/components/api/load-state";
import { DOCUMENT_ACCEPT, documentKind } from "@/lib/document-kind";
import { ApiError } from "@/lib/api/client";
import { LinkButton } from "@/components/common/link-button";
import { ASSESSMENT_ITEM_TYPES, CHOOSE_COPY, DRAFT_COPY, CREATE_COPY, LOADING_COPY, NONE_LEFT_COPY, WHICH_COPY, builderTypeFor, isAssessmentItem, isAssessmentItemType, itemTypeFor, type AssessmentItemType } from "@/lib/assessment-items";
import { useAssessmentList, type AssessmentListSource } from "@/lib/sources/assessments";
import { useCurrentUser } from "@/lib/session";
import { fmtBytes, fmtDateTime, sectionTerm } from "@/lib/helpers";
import { contentStart, finishedTitle, restarted, titleStart, typeAfterNumber } from "@/lib/auto-title";
import { inCapitals } from "@/lib/import-text";
import { isLive, publishState } from "@/lib/publishing";
import { NEW_SECTION, sectionVisibilityMessage, useCourseContentSource, type CourseContentSource } from "@/lib/sources/course-content";
import { Refused } from "@/lib/sources/load";
import { refusalText, useRun } from "@/lib/use-run";
import { PublishControl, VisibilityField, type Visibility } from "@/components/course/publish-control";
import type { ContentItem, ContentType, Course, CourseModule, SectionLabel } from "@/lib/types";
import { cn } from "@/lib/utils";

const ADDABLE: ContentType[] = ["text", "video", "document", "link", ...ASSESSMENT_ITEM_TYPES];
const SECTION_LABELS: SectionLabel[] = ["Section", "Module", "Topic", "Week", "Unit"];

/**
 * Course sections, Moodle-style (spec sections 25–26). In `edit` mode teachers add
 * sections with a summary, fill them with lessons, videos, documents and
 * links, drag items within or between sections, drag whole sections to
 * reorder them, and show or hide either from students. `view` is read-only.
 */
export function ModuleList({ course, mode, itemHref }: { course: Course; mode: "edit" | "view"; itemHref: (item: ContentItem) => string }) {
  const src = useCourseContentSource(course);
  const [, run] = useRun();
  const { questionsOn, items } = src;
  const canHaveQuestions = (it: ContentItem) => src.videoQuestions && it.type === "video" && !!it.url && !!parseVideoUrl(it.url);
  const modules = src.sections;
  const itemById = (id: string) => modules.flatMap((m) => items(m.id)).find((c) => c.id === id);
  const [moduleDialog, setModuleDialog] = useState<CourseModule | "new" | null>(null);
  const [itemDialog, setItemDialog] = useState<{ moduleId: string; item?: ContentItem } | null>(null);
  const [deleting, setDeleting] = useState<{ kind: "module" | "item"; id: string; title: string } | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const edit = mode === "edit";
  // Each action needs its own permission (spec section 10): a role can, say, publish without deleting.
  const me = useCurrentUser();
  const may = (perm: string) => edit && !!me?.can(perm);
  const can = {
    addSection: may("modules.create"),
    editSection: may("modules.update"),
    deleteSection: may("modules.delete"),
    addItem: may("content.create"),
    editItem: may("content.update"),
    deleteItem: may("content.delete"),
    publish: may("content.publish"),
  };
  const reorder = can.editSection || can.editItem;
  const term = sectionTerm(course);
  const isOpen = (id: string, i: number) => open[id] ?? i < 4;

  /** Writes a new order for a section's items (optionally moving one in from another section). */
  const placeItem = (itemId: string, sectionId: string, beforeId: string | null) => run(() => src.placeItem(itemId, sectionId, beforeId));
  const placeSection = (sectionId: string, beforeId: string | null) => run(() => src.placeSection(sectionId, beforeId));
  const moveSection = (m: CourseModule, dir: -1 | 1) => {
    const idx = modules.findIndex((x) => x.id === m.id);
    const target = modules[idx + dir];
    if (target) placeSection(m.id, dir === -1 ? target.id : (modules[idx + 2]?.id ?? null));
  };
  const moveItem = (list: ContentItem[], it: ContentItem, dir: -1 | 1) => {
    const idx = list.findIndex((x) => x.id === it.id);
    if (!list[idx + dir]) return;
    placeItem(it.id, it.moduleId, dir === -1 ? list[idx - 1]!.id : (list[idx + 2]?.id ?? null));
  };

  /** Applies a visibility change; in the demo, students hear when something becomes visible now. */
  const setSectionVisibility = (m: CourseModule, v: Visibility, withContent = false) =>
    run(async () => {
      await src.setSectionVisibility(m, v, withContent);
      toast.success(sectionVisibilityMessage(term, v, withContent, src.notifies));
    });
  const setItemVisibility = (it: ContentItem, v: Visibility) =>
    run(async () => {
      await src.setItemVisibility(it, v);
      const state = publishState(v);
      const section = modules.find((x) => x.id === it.moduleId);
      toast.success(state === "published" ? (section && !isLive(section) ? `Published — students will see it when “${section.title}” is published` : src.notifies ? "Published — students notified" : "Published") : state === "scheduled" ? `Scheduled for ${fmtDateTime(v.availableFrom!)}` : "Unpublished — back to draft");
    });

  // Drag ids: "s:<sectionId>" for sections, "i:<itemId>" for items. Drop targets:
  // an item ("i:") inserts before it; a section header ("s:") or a section's end zone ("end:") appends.
  const dnd = useDragDrop((drag, target) => {
    if (!target) return;
    const [kind, id] = drag.split(":") as ["s" | "i", string];
    const [tk, tid] = target.split(":") as ["s" | "i" | "end", string];
    if (kind === "s") {
      const sec = tk === "s" || tk === "end" ? tid : itemById(tid)?.moduleId;
      if (sec && sec !== id) void placeSection(id, sec);
      return;
    }
    if (tk === "i") {
      if (tid === id) return;
      const t = itemById(tid);
      if (t) void placeItem(id, t.moduleId, t.id);
    } else void placeItem(id, tid, null);
    if (tk !== "i" || itemById(tid)?.moduleId !== itemById(id)?.moduleId) {
      const sec = modules.find((m) => m.id === (tk === "i" ? itemById(tid)?.moduleId : tid));
      if (sec) setOpen((o) => ({ ...o, [sec.id]: true }));
    }
  });

  if (src.state.pending || src.state.error) return <PageLoading state={src.state} />;
  if (modules.length === 0)
    return (
      <>
        <EmptyState
          title={edit ? `No ${term.lower}s yet` : "No content yet"}
          description={edit ? `Organise the course into ${term.lower}s, e.g. “${term.one} 1 — Introduction”, then add lessons, videos, documents and links to each.` : "Content added by the teacher appears here."}
          action={can.addSection && <Button onClick={() => setModuleDialog("new")}><Plus /> Add {term.lower}</Button>}
        />
        {edit && <ModuleDialog course={course} src={src} value={moduleDialog} onClose={() => setModuleDialog(null)} canName={can.editSection} />}
      </>
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => setOpen(Object.fromEntries(modules.map((m) => [m.id, true])))}>
          <ChevronsUpDown /> Expand all
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setOpen(Object.fromEntries(modules.map((m) => [m.id, false])))}>
          <ChevronsDownUp /> Collapse all
        </Button>
        {(can.editSection || can.addSection) && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {can.editSection && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Call them
              <AppSelect
                aria-label="What to call sections"
                className="w-32"
                value={term.one}
                onChange={(v) => run(async () => (await src.setLabel(v as SectionLabel), toast.success(`Now called ${v.toLowerCase()}s`)))}
                options={SECTION_LABELS.map((l) => ({ value: l, label: `${l}s` }))}
              />
            </label>
            )}
            {can.addSection && (
            <Button onClick={() => setModuleDialog("new")}>
              <Plus /> Add {term.lower}
            </Button>
            )}
          </div>
        )}
      </div>
      {reorder && <p className="text-xs text-muted-foreground">Drag items by their handle to reorder them or move them to another {term.lower}; drag a {term.lower} by its handle to reorder {term.lower}s. You can also tap a handle, then tap where it goes.</p>}

      {modules.map((m, mi) => {
        const list = items(m.id);
        const hiddenCount = list.filter((i) => !isLive(i)).length;
        const expanded = isOpen(m.id, mi);
        return (
          <Card key={m.id} data-drop={`s:${m.id}`} className={cn("gap-0 p-0 transition-shadow", dnd.over === `s:${m.id}` && "ring-2 ring-primary/50", dnd.picked && "cursor-copy", !isLive(m) && "border-dashed")} onClick={() => reorder && dnd.picked && dnd.place(`end:${m.id}`)}>
            <div className="flex items-start gap-2 px-3 py-3 sm:px-4">
              {can.editSection && (
                <span {...dnd.chip(`s:${m.id}`, m.title)} tabIndex={0} role="button" aria-label={`Drag ${m.title}`} className={cn("mt-0.5 cursor-grab rounded p-0.5 text-muted-foreground hover:bg-muted active:cursor-grabbing", dnd.picked === `s:${m.id}` && "bg-primary/10 text-primary")}>
                  <GripVertical className="size-4" />
                </span>
              )}
              <button type="button" className="group flex min-w-0 flex-1 items-start gap-2 text-left" onClick={(e) => (e.stopPropagation(), setOpen((o) => ({ ...o, [m.id]: !expanded })))} aria-expanded={expanded}>
                <ChevronDown className={cn("mt-1 size-4 shrink-0 transition-transform", !expanded && "-rotate-90")} />
                <span className="min-w-0">
                  <span className="block font-semibold">{m.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {list.length} item{list.length === 1 ? "" : "s"}
                    {edit && hiddenCount > 0 && ` · ${hiddenCount} not published`}
                  </span>
                </span>
              </button>
              <PublishControl
                value={m}
                readOnly={!can.publish}
                onChange={(v) => setSectionVisibility(m, v)}
                extra={
                  <>
                    <DropdownMenuItem onClick={() => setSectionVisibility(m, { published: true }, true)}>
                      <Eye /> Publish {term.lower} and all its content
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setSectionVisibility(m, { published: false }, true)}>
                      <EyeOff /> Unpublish {term.lower} and all its content
                    </DropdownMenuItem>
                  </>
                }
              />
              {(can.addItem || can.editSection || can.deleteSection) && (
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`${term.one} actions`} onClick={(e) => e.stopPropagation()} />}>
                    <MoreHorizontal />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    {can.addItem && (
                      <DropdownMenuItem onClick={() => setItemDialog({ moduleId: m.id })}>
                        <Plus /> Add content
                      </DropdownMenuItem>
                    )}
                    {can.editSection && (
                      <>
                        <DropdownMenuItem onClick={() => setModuleDialog(m)}>
                          <Pencil /> Edit {term.lower}
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={mi === 0} onClick={() => moveSection(m, -1)}>
                          <ArrowUp /> Move up
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={mi === modules.length - 1} onClick={() => moveSection(m, 1)}>
                          <ArrowDown /> Move down
                        </DropdownMenuItem>
                      </>
                    )}
                    {can.deleteSection && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onClick={() => setDeleting({ kind: "module", id: m.id, title: m.title })}>
                          <Trash2 /> Delete {term.lower}
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
            {expanded && (
              <>
                {m.description && (
                  <div className="px-4 pb-3 text-sm text-muted-foreground sm:pl-12">
                    <RichText text={m.description} />
                  </div>
                )}
                <ul className="border-t">
                  {list.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">Nothing in this {term.lower} yet{can.addItem ? " — add content or drag items here." : "."}</li>}
                  {list.map((it, ii) => {
                    const M = contentMeta(it);
                    return (
                      <li
                        key={it.id}
                        data-drop={`i:${it.id}`}
                        onClick={(e) => reorder && dnd.picked && (e.stopPropagation(), dnd.place(`i:${it.id}`))}
                        className={cn("relative flex items-center gap-2 border-b px-3 py-2.5 last:border-0 sm:px-4", dnd.over === `i:${it.id}` && "before:absolute before:inset-x-3 before:-top-px before:h-0.5 before:rounded before:bg-primary", dnd.picked === `i:${it.id}` && "bg-primary/5")}
                      >
                        {can.editItem && (
                          <span {...dnd.chip(`i:${it.id}`, it.title)} tabIndex={0} role="button" aria-label={`Drag ${it.title}`} className="cursor-grab rounded p-0.5 text-muted-foreground/70 hover:bg-muted hover:text-foreground active:cursor-grabbing">
                            <GripVertical className="size-4" />
                          </span>
                        )}
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                          <M.icon className={cn("size-4", M.color)} />
                        </span>
                        <Link href={itemHref(it)} className="min-w-0 flex-1 hover:underline" onClick={(e) => dnd.picked && e.preventDefault()}>
                          <p className={cn("truncate text-sm font-medium", !isLive(it) && "text-muted-foreground")}>{it.title}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {M.label}
                            {it.durationMinutes ? ` · ${it.durationMinutes} min` : ""}
                            {it.fileSize ? ` · ${fmtBytes(it.fileSize)}` : ""}
                            {questionsOn(it.id) > 0 ? ` · ${questionsOn(it.id) === 1 ? "1 question" : `${questionsOn(it.id)} questions`}` : ""}
                            {it.description ? ` · ${it.description}` : ""}
                          </p>
                        </Link>
                        {isLesson(it) && <OutcomeMarker item={it} />}
                        {src.assessmentDraft(it) && (
                          <span className="hidden shrink-0 items-center gap-1 rounded-full border border-amber-500/40 px-2 py-0.5 text-[11px] text-amber-700 sm:inline-flex dark:text-amber-400" title="Students see it once you publish it from its own page">
                            <EyeOff className="size-3" /> {DRAFT_COPY[it.type as AssessmentItemType].label}
                          </span>
                        )}
                        <PublishControl value={it} readOnly={!can.publish} onChange={(v) => setItemVisibility(it, v)} compactOnMobile />
                        {(can.editItem || can.publish || can.deleteItem) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" aria-label="Item actions" onClick={(e) => e.stopPropagation()} />}>
                              <MoreHorizontal />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              {can.editItem && it.type !== "recording" && (it.type !== "scorm" || may("scorm.upload")) && (
                                <DropdownMenuItem onClick={() => setItemDialog({ moduleId: m.id, item: it })}>
                                  <Pencil /> Edit
                                </DropdownMenuItem>
                              )}
                              {can.editItem && canHaveQuestions(it) && (
                                <DropdownMenuItem render={<Link href={`${itemHref(it)}/interactive`} />}>
                                  <ListVideo /> {questionsOn(it.id) > 0 ? "Edit video questions" : "Add video questions"}
                                </DropdownMenuItem>
                              )}
                              {can.publish && (
                                <>
                                  <DropdownMenuItem disabled={isLive(it)} onClick={() => setItemVisibility(it, { published: true })}>
                                    <Eye /> Publish now
                                  </DropdownMenuItem>
                                  <DropdownMenuItem disabled={!it.published} onClick={() => setItemVisibility(it, { published: false })}>
                                    <EyeOff /> Unpublish
                                  </DropdownMenuItem>
                                </>
                              )}
                              {can.editItem && (
                              <>
                              <DropdownMenuItem disabled={ii === 0} onClick={() => moveItem(list, it, -1)}>
                                <ArrowUp /> Move up
                              </DropdownMenuItem>
                              <DropdownMenuItem disabled={ii === list.length - 1} onClick={() => moveItem(list, it, 1)}>
                                <ArrowDown /> Move down
                              </DropdownMenuItem>
                              {modules.length > 1 && (
                                <DropdownMenuSub>
                                  <DropdownMenuSubTrigger>
                                    <FolderInput /> Move to {term.lower}
                                  </DropdownMenuSubTrigger>
                                  <DropdownMenuSubContent className="w-56">
                                    {modules
                                      .filter((x) => x.id !== m.id)
                                      .map((x) => (
                                        <DropdownMenuItem key={x.id} onClick={() => void placeItem(it.id, x.id, null).then((ok) => ok && toast.success(`Moved to ${x.title}`))}>
                                          <span className="min-w-0 break-words">{x.title}</span>
                                        </DropdownMenuItem>
                                      ))}
                                  </DropdownMenuSubContent>
                                </DropdownMenuSub>
                              )}
                              </>
                              )}
                              {can.deleteItem && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem variant="destructive" onClick={() => setDeleting({ kind: "item", id: it.id, title: it.title })}>
                                    <Trash2 /> Delete
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {can.addItem && (
                  <div data-drop={`end:${m.id}`} className={cn("border-t px-3 py-2 sm:px-4", dnd.over === `end:${m.id}` && "bg-primary/5")}>
                    <Button variant="ghost" size="sm" onClick={(e) => (e.stopPropagation(), setItemDialog({ moduleId: m.id }))}>
                      <Plus /> Add an activity or resource
                    </Button>
                  </div>
                )}
              </>
            )}
          </Card>
        );
      })}
      {dnd.overlay}

      {edit && (
        <>
          {can.addSection && <Button variant="outline" className="w-full border-dashed" onClick={() => setModuleDialog("new")}>
            <Plus /> Add {term.lower}
          </Button>}
          <ModuleDialog course={course} src={src} value={moduleDialog} onClose={() => setModuleDialog(null)} canName={can.editSection} />
          <AddContentDialog course={course} value={itemDialog} onClose={() => setItemDialog(null)} types={may("scorm.upload") ? [...ADDABLE, "scorm"] : ADDABLE} />
          <ConfirmDialog
            open={!!deleting}
            onOpenChange={(o) => !o && setDeleting(null)}
            title={`Delete “${deleting?.title}”?`}
            description={deleting?.kind === "module" ? `The ${term.lower} and all of its content will be removed.` : "This item will be removed from the course."}
            destructive
            confirmLabel="Delete"
            onConfirm={() => {
              if (!deleting) return;
              const section = deleting.kind === "module" ? modules.find((m) => m.id === deleting.id) : undefined;
              const item = deleting.kind === "item" ? itemById(deleting.id) : undefined;
              void run(async () => {
                if (section) await src.removeSection(section);
                else if (item) await src.removeItem(item);
                toast.success("Deleted");
              });
            }}
          />
        </>
      )}
    </div>
  );
}

function ModuleDialog({ course, src, value, onClose, canName }: { course: Course; src: CourseContentSource; value: CourseModule | "new" | null; onClose: () => void; canName: boolean }) {
  const current = sectionTerm(course).one as SectionLabel;
  // The word the course uses. The first time, the teacher picks it; after that it starts on the course's own.
  const [label, setLabel] = useState<SectionLabel | "">("");
  const term = sectionTerm({ sectionLabel: label || current });
  const [busy, run] = useRun();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<Visibility>({ published: true });
  const [loaded, setLoaded] = useState<string | null>(null);
  const start = (word: string) => (word ? titleStart(word, src.sections.map((m) => m.title)) : "");
  /** Picking another word changes the start of the title too, unless the teacher has written their own. */
  const rename = (word: SectionLabel) => {
    setTitle((was) => restarted(was, start(label), start(word)));
    setLabel(word);
  };
  const key = value === "new" ? "new" : value?.id ?? null;
  if (key !== loaded) {
    setLoaded(key);
    const word = value === "new" && canName && src.sections.length === 0 && current === "Section" ? "" : current;
    setLabel(word);
    setTitle(value && value !== "new" ? value.title : start(word));
    setDescription(value && value !== "new" ? value.description : "");
    setVisibility(value && value !== "new" ? { published: value.published, availableFrom: value.availableFrom } : { published: true });
  }
  return (
    <Dialog open={value !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{value === "new" ? `Add ${term.lower}` : `Edit ${term.lower}`}</DialogTitle>
          <DialogDescription>A {term.lower} groups related lessons, videos, documents and links — like a topic or week in Moodle.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (value === "new" && !label) return toast.error("Choose what to call it first");
            if (title.trim().length < 3) return toast.error(`Give the ${term.lower} a title`);
            if (!value) return;
            void run(async () => {
              if (value === "new" && label && label !== current) await src.setLabel(label);
              await src.saveSection(value === "new" ? null : value, { title: inCapitals(finishedTitle(title)), description, visibility });
              if (value !== "new") toast.success(`${term.one} updated`);
              else toast.success(publishState(visibility) === "published" ? `${term.one} added and published` : publishState(visibility) === "scheduled" ? `${term.one} added — opens ${fmtDateTime(visibility.availableFrom!)}` : `${term.one} added as a draft`);
              onClose();
            });
          }}
        >
          {value === "new" && canName && (
            <Field label="What do you call it?" htmlFor="ml" required hint="Used for the whole course: every section takes this name.">
              <AppSelect id="ml" className="w-full sm:w-60" placeholder="Choose a name" value={label || null} onChange={(v) => rename(v as SectionLabel)} options={SECTION_LABELS.map((l) => ({ value: l, label: l }))} />
            </Field>
          )}
          <Field label="Title" htmlFor="mt" required hint="Saved in capital letters.">
            <Input id="mt" onFocus={typeAfterNumber} className="uppercase" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          </Field>
          <Field label="Summary" htmlFor="md" hint={`Shown to students at the top of the ${term.lower}.`}>
            <RichTextEditor id="md" value={description} onChange={setDescription} placeholder="What students will learn here" minHeight="8rem" />
          </Field>
          <Field label="Visibility" hint={`Publishing the ${term.lower} shows it with its published items; items can also be published or scheduled one by one.`}>
            <VisibilityField value={visibility} onChange={setVisibility} noun={term.lower} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Save
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Add content on a course page: with the course's own assessments, to place them and to number new ones. */
function AddContentDialog(props: Omit<React.ComponentProps<typeof ContentDialog>, "works">) {
  return <ContentDialog {...props} works={useAssessmentList({ courseId: props.course.id })} />;
}

/**
 * Content builder dialog for lessons, video, files and external resources (spec sections 26–27).
 * `types` is what can be added: SCORM packages only for users with scorm.upload
 * (the Super Administrator). With `pickSection` the user chooses the section here.
 */
export function ContentDialog({
  course,
  value,
  onClose,
  types,
  pickSection,
  title: dialogTitle,
  works,
}: {
  course: Course;
  value: { moduleId: string; item?: ContentItem } | null;
  onClose: () => void;
  types: ContentType[];
  pickSection?: boolean;
  title?: string;
  /** The course's assessments, when they can be placed here. */
  works?: AssessmentListSource;
}) {
  const src = useCourseContentSource(course);
  const maxMb = src.maxUploadMb;
  const sections = src.sections;
  const term = sectionTerm(course);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [moduleId, setModuleId] = useState("");
  const [type, setType] = useState<ContentType>("text");
  // What the teacher wrote; null while the title is still only its number, which may arrive after the dialog opens.
  const [own, setTitle] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [duration, setDuration] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [visibility, setVisibility] = useState<Visibility>({ published: true });
  const [graded, setGraded] = useState(true);
  const [outcomes, setOutcomes] = useState("");
  const [indicators, setIndicators] = useState("");
  const [assessmentId, setAssessmentId] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const key = value ? value.item?.id ?? `new-${value.moduleId}` : null;
  if (key !== loaded) {
    setLoaded(key);
    const it = value?.item;
    setModuleId(value?.moduleId || sections[0]?.id || NEW_SECTION);
    setType(it?.type ?? types[0] ?? "text");
    setTitle(it?.title ?? null);
    setDescription(it?.description ?? "");
    setBody(it?.body ?? "");
    setUrl(it?.url ?? "");
    setDuration(it?.durationMinutes ? String(it.durationMinutes) : "");
    setFile(null);
    setVisibility(it ? { published: it.published, availableFrom: it.availableFrom } : { published: true });
    setGraded(it ? (it.scorm?.countsInGradebook ?? !!it.refId) : true);
    setOutcomes(toLines(it?.learningOutcomes));
    setIndicators(toLines(it?.learningIndicators));
    setAssessmentId("");
    setErr(null);
  }
  /** Where a new item of this type starts: its kind and the next number in the course. */
  const startOf = (t: ContentType) => {
    if (value?.item) return "";
    if (!isAssessmentItemType(t)) return contentStart(t, sections.flatMap((m) => src.items(m.id)).filter((i) => i.type === t).map((i) => i.title));
    if (!works || works.state.pending) return "";
    return contentStart(t, works.rows.filter((a) => a.courseId === course.id && !a.scormContentId && a.type === builderTypeFor(t)).map((a) => a.title));
  };
  const title = own ?? startOf(type);
  /** Another type changes the start of the title, unless the teacher wrote their own; a chosen assessment is let go with its title. */
  const pickType = (t: ContentType) => {
    if (t === type) return;
    setTitle(own === null || assessmentId ? null : restarted(own, startOf(type), startOf(t)));
    setAssessmentId("");
    setType(t);
    setErr(null);
  };
  const needsUrl = type === "video" || type === "link";
  const needsFile = type === "document" || type === "scorm";
  const placing = isAssessmentItemType(type);
  // Each assessment goes in the course once (spec section 26).
  const placed = new Set(sections.flatMap((m) => src.items(m.id)).filter(isAssessmentItem).map((i) => i.refId!));

  const save = async () => {
    if (placing && !value?.item && !assessmentId) return setErr(CHOOSE_COPY[type].label);
    if (finishedTitle(title).length < 2) return setErr("Enter a title");
    if (type === "text" && body.trim().length < 10) return setErr("Write the lesson content");
    if (needsUrl && !/^https?:\/\/\S+$/.test(url.trim())) return setErr("Enter a full URL starting with https://");
    if (needsFile && !file && !value?.item?.fileName && !url.trim()) return setErr("Upload a file or paste a link to it");
    if (file && maxMb && file.size > maxMb * 1024 * 1024) return setErr(`Files must be ${maxMb} MB or smaller`);
    if (type === "document" && file && documentKind(file.name) === "unsupported") return setErr("This kind of file can't be shown in the platform. Upload a PDF, Word, Excel or PowerPoint file, an image or a text file.");
    if (busy) return;
    setBusy(true);
    try {
      await src.saveItem(
        value?.item,
        { sectionId: moduleId, type, title: value?.item ? title : finishedTitle(title), description, body, url, durationMinutes: duration ? Number(duration) : undefined, file, visibility, outcomes: fromLines(outcomes), indicators: fromLines(indicators), graded, assessmentId: placing ? assessmentId : undefined },
        (share) => setProgress(Math.round(share * 100)),
      );
    } catch (e) {
      if (!(e instanceof ApiError || e instanceof Refused)) throw e;
      return setErr(refusalText(e));
    } finally {
      setBusy(false);
      setProgress(null);
    }
    const state = publishState(visibility);
    toast.success(value?.item ? "Content updated" : state === "published" ? (src.notifies ? "Content published — students notified" : "Content published") : state === "scheduled" ? `Scheduled — opens ${fmtDateTime(visibility.availableFrom!)}` : "Saved as draft");
    onClose();
  };

  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn("sm:max-w-2xl", type === "text" && "sm:max-w-4xl")}>
        <DialogHeader>
          <DialogTitle>{dialogTitle ?? (value?.item ? "Edit content" : "Add content")}</DialogTitle>
          <DialogDescription>
            {types.length === 1 && types[0] === "scorm" ? `Add a SCORM package to ${course.title}.` : `Text lessons, videos, documents, external links, assignments, quizzes and assessments${types.includes("scorm") ? ", and SCORM packages" : ""}.`}
          </DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[65vh] gap-4 overflow-y-auto pr-1">
          {pickSection && !value?.item && (
            <Field label={term.one} htmlFor="csec" hint={sections.length ? undefined : `This course has no ${term.lower}s yet, so one called “Interactive lessons” will be created.`}>
              <AppSelect
                aria-label={term.one}
                value={moduleId}
                onChange={setModuleId}
                options={sections.length ? sections.map((m) => ({ value: m.id, label: m.title })) : [{ value: NEW_SECTION, label: "Interactive lessons (new)" }]}
              />
            </Field>
          )}
          {!value?.item && types.length > 1 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {types.map((t) => {
                const M = CONTENT_META[t];
                return (
                  <button key={t} type="button" onClick={() => pickType(t)} className={cn("flex flex-col items-center gap-1 rounded-lg border p-2 text-center text-xs", type === t ? "border-primary bg-accent" : "hover:bg-muted")}>
                    <M.icon className={cn("size-5", M.color)} />
                    {t === "assessment" ? "Test, project or exam" : M.label}
                  </button>
                );
              })}
            </div>
          )}
          {placing && !value?.item && works && (
            <AssessmentPicker
              course={course}
              list={works}
              typed={assessmentId || own === null || own.trim() === startOf(type).trim() ? "" : own.trim()}
              type={type}
              sectionId={moduleId}
              placed={placed}
              value={assessmentId}
              onChange={(a) => (setAssessmentId(a.id), setTitle(a.title), setErr(null))}
            />
          )}
          <Field label="Title" htmlFor="ct" required>
            <Input id="ct" onFocus={typeAfterNumber} value={title} onChange={(e) => (setTitle(e.target.value), setErr(null))} />
          </Field>
          <Field label="Description" htmlFor="cd">
            <Input id="cd" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          {type === "text" && (
            <Field label="Lesson content" htmlFor="cb" hint="Format with the toolbar, as in a word processor. Text pasted from Word keeps its bold, italics, headings and lists. Type $x^2$, or use the equation button, for maths." required>
              <RichTextEditor id="cb" value={body} onChange={(v) => (setBody(v), setErr(null))} minHeight="22rem" />
            </Field>
          )}
          {needsUrl && (
            <Field label={type === "video" ? "Video URL" : "Resource URL"} htmlFor="cu" required hint={type === "video" ? "MP4 link, YouTube or Vimeo" : "The platform will try to display the page inside the classroom."}>
              <Input id="cu" value={url} onChange={(e) => (setUrl(e.target.value), setErr(null))} placeholder="https://" />
            </Field>
          )}
          {type === "scorm" && value?.item ? (
            <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">A package can&apos;t be replaced: to use another one, add it as a new item, then delete this one.</p>
          ) : needsFile && (
            <Field
              label={type === "scorm" ? "SCORM package (.zip)" : "File"}
              hint={
                type === "scorm"
                  ? maxMb
                    ? `Up to ${maxMb} MB. A SCORM 1.2 or SCORM 2004 package exported from Articulate, iSpring, Adobe Captivate, H5P or another authoring tool, with imsmanifest.xml inside.`
                    : "A SCORM 1.2 or SCORM 2004 package exported from Articulate, iSpring, Adobe Captivate, H5P or another authoring tool, with imsmanifest.xml inside."
                  : maxMb === null
                    ? `Opens in the platform's viewer: PDF, Word (.docx), Excel (.xlsx/.csv), PowerPoint (.pptx), images and text.${value?.item?.fileName ? ` Current: ${value.item.fileName}` : ""}`
                    : `Up to ${maxMb} MB. Opens in the platform's viewer: PDF, Word (.docx), Excel (.xlsx/.csv), PowerPoint (.pptx), images and text. The platform labels it from the file (PDF, Slides, Word document…).${value?.item?.fileName ? ` Current: ${value.item.fileName}` : ""}`
              }
              required
            >
              <Input type="file" accept={type === "scorm" ? ".zip,application/zip" : DOCUMENT_ACCEPT} onChange={(e) => (setFile(e.target.files?.[0] ?? null), setErr(null))} />
            </Field>
          )}
          {(type === "text" || type === "video") && (
            <Field label="Estimated duration (minutes)" htmlFor="cdur">
              <Input id="cdur" numeric="integer" min={1} value={duration} onChange={(e) => setDuration(e.target.value)} className="w-32" />
            </Field>
          )}
          {isLesson({ type }) && (
            <fieldset className="grid gap-3 rounded-lg border border-dashed p-3">
              <legend className="flex items-center gap-1.5 px-1 text-sm font-medium">
                <Target className="size-4 text-primary" /> Learning outcomes and indicators
              </legend>
              <p className="-mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <EyeOff className="size-3.5 shrink-0" /> Only teachers and administrators see these — never students. One per line.
              </p>
              <Field label="Learning outcomes" htmlFor="clo" hint="What learners will be able to do after this lesson.">
                <Textarea id="clo" className="min-h-28" value={outcomes} onChange={(e) => setOutcomes(e.target.value)} placeholder={"Learners can explain the four parts of a computer system.\nLearners can identify input and output devices."} />
              </Field>
              <Field label="Learning indicators" htmlFor="cli" hint="How you'll see that learners have achieved them.">
                <Textarea id="cli" className="min-h-28" value={indicators} onChange={(e) => setIndicators(e.target.value)} placeholder={"Name two input and two output devices.\nLabel the parts on a diagram of a computer."} />
              </Field>
            </fieldset>
          )}
          {type === "scorm" && (
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <span>
                Count in the gradebook
                <span className="block text-xs text-muted-foreground">Each student&apos;s best score from the package is recorded as a grade out of 100.</span>
              </span>
              <Switch checked={graded} onCheckedChange={setGraded} />
            </label>
          )}
          <Field label="Visibility">
            <VisibilityField value={visibility} onChange={setVisibility} noun="item" />
          </Field>
          {err && <p className="text-sm text-destructive">{err}</p>}
        </div>
        <div className="flex items-center justify-end gap-2">
          {progress !== null && <span className="mr-auto text-sm text-muted-foreground tabular-nums">Uploading… {progress}%</span>}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy}>
            Save
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Which of the course's assignments, quizzes or assessments the item places
 * (spec section 26): only ones of that kind that aren't in the course yet.
 * Teachers can make a new one instead, with the title typed so far; it comes
 * back into this section.
 */
function AssessmentPicker({ course, list, typed, type, sectionId, placed, value, onChange }: { course: Course; list: AssessmentListSource; typed: string; type: AssessmentItemType; sectionId: string; placed: ReadonlySet<string>; value: string; onChange: (a: { id: string; title: string }) => void }) {
  const me = useCurrentUser();
  const pathname = usePathname();
  const options = list.rows.filter((a) => a.courseId === course.id && !a.scormContentId && itemTypeFor(a.type) === type && !placed.has(a.id));
  const create = me?.portal === "teacher" && sectionId !== NEW_SECTION;
  return (
    <div className="grid gap-2 rounded-lg border bg-muted/30 p-3">
      {list.state.pending ? (
        <p className="text-sm text-muted-foreground">{LOADING_COPY[type].label}</p>
      ) : options.length ? (
        <Field label={WHICH_COPY[type].label} htmlFor="casm" required hint="Students see it here once it's published. Its questions, due date and marks stay on its own page.">
          <AppSelect
            id="casm"
            aria-label={WHICH_COPY[type].label}
            value={value || null}
            onChange={(id) => {
              const a = options.find((x) => x.id === id);
              if (a) onChange(a);
            }}
            options={options.map((a) => ({ value: a.id, label: a.status === "draft" ? `${a.title} (draft)` : a.title }))}
          />
        </Field>
      ) : (
        <p className="text-sm text-muted-foreground">{NONE_LEFT_COPY[type].label}</p>
      )}
      {create && (
        <LinkButton variant="outline" size="sm" className="justify-self-start" href={`/teacher/assessments/new?type=${builderTypeFor(type)}&course=${encodeURIComponent(course.id)}&section=${encodeURIComponent(sectionId)}&from=${encodeURIComponent(pathname)}${typed ? `&title=${encodeURIComponent(typed)}` : ""}`}>
          <Plus /> {CREATE_COPY[type].label}
        </LinkButton>
      )}
    </div>
  );
}

/** Staff-only marker: whether this lesson has its learning outcomes and indicators (spec section 25.2). */
function OutcomeMarker({ item }: { item: ContentItem }) {
  const status = outcomeStatus(item);
  const n = (item.learningOutcomes?.length ?? 0) + (item.learningIndicators?.length ?? 0);
  return (
    <span
      className={cn(
        "hidden shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] sm:inline-flex",
        status === "complete" ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-400" : status === "partial" ? "border-amber-500/40 text-amber-700 dark:text-amber-400" : "border-dashed text-muted-foreground",
      )}
      title={`${OUTCOME_LABEL[status]} — only staff see this`}
    >
      <Target className="size-3" /> {status === "missing" ? "No outcomes" : status === "partial" ? "Outcomes only" : `${n} outcomes & indicators`}
    </span>
  );
}
