"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, BookOpen, ChevronRight, FolderOpen, Landmark, MoreHorizontal, Pencil, Plus, School, Search, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { Field } from "@/components/forms/field";
import { contentMeta } from "@/components/course/content-meta";
import { ResourceViewer } from "@/components/course/resource-viewer";
import { DocumentViewer } from "@/components/media/document-viewer";
import { VideoPlayer } from "@/components/media/video-player";
import { DOCUMENT_ACCEPT } from "@/lib/document-kind";
import { fmtBytes, fmtDate } from "@/lib/helpers";
import { GENERAL, groupBySubject, groupByType, type MaterialGroup } from "@/lib/material-groups";
import { useRun } from "@/lib/use-run";
import {
  useCountryClasses,
  useCountryMaterials,
  useMaterialFile,
  useSchoolMaterials,
  type ClassMaterialView,
  type MaterialClass,
  type MaterialDraft,
} from "@/lib/sources/class-materials";
import type { ClassMaterialType, ID } from "@/lib/types";
import { cn } from "@/lib/utils";

const TYPES: { type: ClassMaterialType; label: string }[] = [
  { type: "video", label: "Video" },
  { type: "document", label: "Document" },
  { type: "link", label: "Link" },
];

const metaOf = (m: Pick<ClassMaterialView, "type" | "fileName" | "url">) => contentMeta({ type: m.type, fileName: m.fileName, url: m.url });

// ---------------------------------------------------------------------------
// Viewing
// ---------------------------------------------------------------------------

/** Opens a material in the platform's viewer (spec section 27): videos play, documents open, links show in the page. */
export function MaterialViewer({ material, where, onClose }: { material: ClassMaterialView | null; where: "school" | "country"; onClose: () => void }) {
  return (
    <Dialog open={!!material} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-4xl">{material && <MaterialBody material={material} where={where} />}</DialogContent>
    </Dialog>
  );
}

function MaterialBody({ material: m, where }: { material: ClassMaterialView; where: "school" | "country" }) {
  const file = useMaterialFile(m, where, true);
  const M = metaOf(m);
  const isMp4 = !!m.url && /\.(mp4|webm|ogg)(\?|$)/i.test(m.url);
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <M.icon className={cn("size-5 shrink-0", M.color)} /> {m.title}
        </DialogTitle>
        {m.description && <DialogDescription>{m.description}</DialogDescription>}
      </DialogHeader>
      <div className="max-h-[75vh] overflow-y-auto">
        {m.type === "video" && m.url && (isMp4 ? <VideoPlayer src={m.url} title={m.title} /> : <ResourceViewer url={m.url} title={m.title} />)}
        {m.type === "link" && m.url && <ResourceViewer url={m.url} title={m.title} />}
        {m.type === "document" &&
          (file.url ? (
            <DocumentViewer url={file.url} fileName={m.fileName ?? m.title} allowDownload={file.canDownload} className="h-[75vh]" />
          ) : (
            <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{file.problem ?? "Opening the file…"}</p>
          ))}
      </div>
    </>
  );
}

function FromBadge({ m }: { m: ClassMaterialView }) {
  return m.from === "country" ? (
    <Badge variant="outline" className="gap-1">
      <Landmark className="size-3" /> From the country office · {m.countryName}
    </Badge>
  ) : (
    <Badge variant="secondary" className="gap-1">
      <School className="size-3" /> Your school
    </Badge>
  );
}

/** Classes as "SHS 1A, SHS 1B" in one's own school, the school named first on the country's page, or counted when there are several schools. */
function classSummary(classes: MaterialClass[], withSchool: boolean): string {
  const schools = new Set(classes.map((c) => c.schoolId));
  if (schools.size > 1) return `${schools.size} schools · ${classes.length} classes`;
  const names = classes.map((c) => c.name).join(", ");
  return withSchool && classes[0] ? `${classes[0].schoolName} · ${names}` : names;
}

function MaterialRow({ m, showFrom, showSubject = true, onOpen, actions }: { m: ClassMaterialView; showFrom: boolean; showSubject?: boolean; onOpen: () => void; actions?: React.ReactNode }) {
  const M = metaOf(m);
  return (
    <Card className="gap-0 p-0">
      <div className="flex items-start gap-3 px-4 py-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <M.icon className={cn("size-5", M.color)} />
        </span>
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
          <p className="font-semibold hover:underline">{m.title}</p>
          {m.description && <p className="text-sm text-muted-foreground">{m.description}</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>{M.label}</span>
            {m.fileSize ? <span>· {fmtBytes(m.fileSize)}</span> : null}
            {showSubject && m.subject && <Badge variant="outline">{m.subject.name}</Badge>}
            {showFrom && <FromBadge m={m} />}
            {m.classes.length > 0 && (
              <span className="flex items-center gap-1">
                <Users className="size-3" /> {classSummary(m.classes, !showFrom)}
              </span>
            )}
            {m.createdAt && <span>· Added {fmtDate(m.createdAt)}</span>}
          </div>
        </button>
        <Button variant="outline" size="sm" onClick={onOpen}>
          Open
        </Button>
        {actions}
      </div>
    </Card>
  );
}

/** Search and a type filter over a list of materials; inside a subject its folders are the types. */
function useFiltered(materials: ClassMaterialView[], byType = true) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | ClassMaterialType>("all");
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return materials.filter((m) => (type === "all" || m.type === type) && (!t || `${m.title} ${m.description} ${m.subject?.name ?? ""}`.toLowerCase().includes(t)));
  }, [materials, q, type]);
  const bar = (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative w-full max-w-xs">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search materials" className="pl-8" aria-label="Search materials" />
      </div>
      {byType && <AppSelect className="w-40" value={type} onChange={(v) => setType(v as typeof type)} options={[{ value: "all", label: "All types" }, ...TYPES.map((t) => ({ value: t.type, label: t.label }))]} />}
    </div>
  );
  return { shown, bar, filtered: q.trim() !== "" || type !== "all" };
}

// ---------------------------------------------------------------------------
// In a school: teachers and administrators have one list, students their subjects first
// ---------------------------------------------------------------------------

export function SchoolClassMaterials() {
  const src = useSchoolMaterials();
  const [open, setOpen] = useState<ClassMaterialView | null>(null);
  const [editing, setEditing] = useState<ClassMaterialView | "new" | null>(null);
  const [classesOf, setClassesOf] = useState<ClassMaterialView | null>(null);
  const [removing, setRemoving] = useState<ClassMaterialView | null>(null);
  const [busy, run] = useRun();
  const [progress, setProgress] = useState<number | null>(null);
  const { shown, bar, filtered } = useFiltered(src.materials);
  const canAdd = src.manager && src.editable;

  if (src.state.pending || src.state.error) return <PageLoading state={src.state} />;

  return (
    <div className="space-y-4">
      {canAdd && (
        <div>
          <Button onClick={() => setEditing("new")}>
            <Plus /> Add material
          </Button>
        </div>
      )}
      {src.materials.length > 0 && bar}
      {src.materials.length === 0 && (
        <EmptyState
          icon={FolderOpen}
          title="No class materials yet"
          description={src.manager ? "Add videos, documents and links for your classes. Your country office can add materials for your classes too." : "Videos, documents and links for your classes will appear here."}
        />
      )}
      {src.materials.length > 0 && shown.length === 0 && filtered && <p className="text-sm text-muted-foreground">No materials match your search.</p>}
      <div className="space-y-2">
        {shown.map((m) => (
          <MaterialRow
            key={m.id}
            m={m}
            showFrom
            onOpen={() => setOpen(m)}
            actions={
              src.manager && src.editable && (m.canChange || m.canRemove) ? (
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`${m.title} actions`} />}>
                    <MoreHorizontal />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {m.canChange && (
                      <DropdownMenuItem onClick={() => setEditing(m)}>
                        <Pencil /> Edit
                      </DropdownMenuItem>
                    )}
                    {!m.canChange && (
                      <DropdownMenuItem onClick={() => setClassesOf(m)}>
                        <Users /> Choose classes
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setRemoving(m)}>
                      <Trash2 /> {m.from === "country" ? "Remove from our school" : "Delete"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : undefined
            }
          />
        ))}
      </div>

      <MaterialViewer material={open} where="school" onClose={() => setOpen(null)} />
      <MaterialDialog
        value={editing}
        subjects={src.subjects}
        maxMb={src.maxUploadMb}
        busy={busy}
        progress={progress}
        description="For the classes you choose. Students and teachers of those classes see it on their Class Materials page."
        onClose={() => setEditing(null)}
        renderClasses={(ids, set) => <SchoolClassPicker classes={src.classes} value={ids} onChange={set} />}
        onSave={(d, file) =>
          void run(async () => {
            setProgress(file ? 0 : null);
            try {
              await src.save(editing === "new" ? null : editing, d, file, (p) => setProgress(Math.round(p * 100)));
            } finally {
              setProgress(null);
            }
            toast.success(editing === "new" ? "Material added" : "Material saved");
            setEditing(null);
          })
        }
      />
      <CountryMaterialClasses
        material={classesOf}
        busy={busy}
        onClose={() => setClassesOf(null)}
        onSave={(ids) =>
          void run(async () => {
            await src.setClasses(classesOf!, ids);
            toast.success(ids.length ? "Classes saved" : "Removed from your school");
            setClassesOf(null);
          })
        }
      />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing?.from === "country" ? "Remove this material from your school?" : "Delete this material?"}
        description={
          removing?.from === "country"
            ? "It leaves all your school's classes. Other schools keep it, and the country office can still see it."
            : "It leaves every class it was given to. This can't be undone."
        }
        confirmLabel={removing?.from === "country" ? "Remove" : "Delete"}
        destructive
        onConfirm={() =>
          void run(async () => {
            await src.remove(removing!);
            toast.success(removing!.from === "country" ? "Removed from your school" : "Material deleted");
            setRemoving(null);
          })
        }
      />
    </div>
  );
}

/**
 * A student's materials: their subjects first, then the materials of the one they open. The open subject is in
 * the address, so the phone's Back button returns to the subjects. A search looks through every subject.
 */
export function StudentClassMaterials() {
  const src = useSchoolMaterials();
  const query = useSearchParams();
  const groups = useMemo(() => groupBySubject(src.materials), [src.materials]);
  if (src.state.pending || src.state.error) return <PageLoading state={src.state} />;
  if (!src.materials.length) return <EmptyState icon={FolderOpen} title="No class materials yet" description="Videos, documents and links for your classes will appear here." />;
  const group = groups.find((g) => g.id === query.get("subject"));
  if (group) {
    const folder = groupByType(group.materials).find((f) => f.id === query.get("type"));
    // Its own search for each: what was typed for one says nothing about the next.
    return folder ? <TypeMaterials key={`${group.id}:${folder.id}`} subject={group} folder={folder} /> : <SubjectMaterials key={group.id} subject={group} />;
  }
  return <MaterialSubjects groups={groups} materials={src.materials} />;
}

type Group = MaterialGroup<ClassMaterialView>;

function MaterialSubjects({ groups, materials }: { groups: Group[]; materials: ClassMaterialView[] }) {
  const { shown, bar, filtered } = useFiltered(materials);
  const pathname = usePathname();
  // Without a single subject there is nothing to choose from.
  const list = filtered || groups.every((g) => g.id === GENERAL);
  return (
    <div className="space-y-4">
      {bar}
      {list ? (
        <MaterialList materials={shown} showSubject />
      ) : (
        <Folders
          folders={groups.map((g) => {
            const Icon = g.id === GENERAL ? FolderOpen : BookOpen;
            return { ...g, href: subjectHref(pathname, g), icon: <Icon className="size-5 text-primary" /> };
          })}
        />
      )}
    </div>
  );
}

const subjectHref = (pathname: string, subject: Group) => `${pathname}?subject=${encodeURIComponent(subject.id)}`;

/** What can be opened, each with how many materials are inside: the subjects, then a subject's types. */
function Folders({ folders }: { folders: (Group & { href: string; icon: React.ReactNode })[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {folders.map((f) => (
        <li key={f.id}>
          <Link href={f.href} className="flex h-full items-center gap-3 rounded-xl border bg-card px-4 py-3 outline-none hover:border-primary/40 hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">{f.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{f.name}</span>
              <span className="block text-sm text-muted-foreground">{f.materials.length === 1 ? "1 material" : `${f.materials.length} materials`}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
      <ArrowLeft className="size-4 shrink-0" /> {children}
    </Link>
  );
}

function SubjectMaterials({ subject }: { subject: Group }) {
  const { shown, bar, filtered } = useFiltered(subject.materials, false);
  const pathname = usePathname();
  return (
    <div className="space-y-4">
      <BackLink href={pathname}>All subjects</BackLink>
      <h2 className="text-lg font-semibold">{subject.name}</h2>
      {bar}
      {filtered ? (
        <MaterialList materials={shown} showSubject={false} />
      ) : (
        <Folders
          folders={groupByType(subject.materials).map((f) => {
            const M = metaOf(f.materials[0]!);
            return { ...f, href: `${subjectHref(pathname, subject)}&type=${f.id}`, icon: <M.icon className={cn("size-5", M.color)} /> };
          })}
        />
      )}
    </div>
  );
}

function TypeMaterials({ subject, folder }: { subject: Group; folder: Group }) {
  const { shown, bar } = useFiltered(folder.materials, false);
  return (
    <div className="space-y-4">
      <BackLink href={subjectHref(usePathname(), subject)}>{subject.name}</BackLink>
      <h2 className="text-lg font-semibold">{folder.name}</h2>
      {bar}
      <MaterialList materials={shown} showSubject={false} />
    </div>
  );
}

function MaterialList({ materials, showSubject }: { materials: ClassMaterialView[]; showSubject: boolean }) {
  const [open, setOpen] = useState<ClassMaterialView | null>(null);
  return (
    <>
      {materials.length === 0 && <p className="text-sm text-muted-foreground">No materials match your search.</p>}
      <div className="space-y-2">
        {materials.map((m) => (
          <MaterialRow key={m.id} m={m} showFrom showSubject={showSubject} onOpen={() => setOpen(m)} />
        ))}
      </div>
      <MaterialViewer material={open} where="school" onClose={() => setOpen(null)} />
    </>
  );
}

/** A school's classes by level, each level with Select all. */
function SchoolClassPicker({ classes, value, onChange }: { classes: { id: ID; name: string; level: string }[]; value: ID[]; onChange: (ids: ID[]) => void }) {
  return <ClassGroups groups={groupBy(classes, (c) => c.level)} value={value} onChange={onChange} label={(c) => c.name} empty="This session has no classes yet." />;
}

/** A country material's classes in this school: the school can only take some off. */
function CountryMaterialClasses({ material, busy, onClose, onSave }: { material: ClassMaterialView | null; busy: boolean; onClose: () => void; onSave: (ids: ID[]) => void }) {
  const [ids, setIds] = useState<ID[]>([]);
  const [loaded, setLoaded] = useState<ID | null>(null);
  if ((material?.id ?? null) !== loaded) {
    setLoaded(material?.id ?? null);
    setIds(material?.classes.map((c) => c.id) ?? []);
  }
  return (
    <Dialog open={!!material} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Choose classes</DialogTitle>
          <DialogDescription>This material is from the country office. You can take it off any of your classes; untick them all to remove it from your school.</DialogDescription>
        </DialogHeader>
        {material && <ClassGroups groups={groupBy(material.classes, (c) => c.level)} value={ids} onChange={setIds} label={(c) => c.name} empty="" />}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => onSave(ids)}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// A country office (and the Super Administrator, per country)
// ---------------------------------------------------------------------------

export function CountryClassMaterials({ countryId }: { countryId: ID }) {
  const src = useCountryMaterials(countryId);
  const [open, setOpen] = useState<ClassMaterialView | null>(null);
  const [editing, setEditing] = useState<ClassMaterialView | "new" | null>(null);
  const [removing, setRemoving] = useState<ClassMaterialView | null>(null);
  const [busy, run] = useRun();
  const [progress, setProgress] = useState<number | null>(null);
  const { shown, bar, filtered } = useFiltered(src.materials);

  if (src.state.pending || src.state.error) return <PageLoading state={src.state} />;

  return (
    <div className="space-y-4">
      <div>
        <Button onClick={() => setEditing("new")}>
          <Plus /> Add material
        </Button>
      </div>
      {src.materials.length > 0 && bar}
      {src.materials.length === 0 && (
        <EmptyState icon={FolderOpen} title="No class materials yet" description="Add videos, documents and links for classes in many schools at once. Schools see them as from the country office." />
      )}
      {src.materials.length > 0 && shown.length === 0 && filtered && <p className="text-sm text-muted-foreground">No materials match your search.</p>}
      <div className="space-y-2">
        {shown.map((m) => (
          <MaterialRow
            key={m.id}
            m={m}
            showFrom={false}
            onOpen={() => setOpen(m)}
            actions={
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`${m.title} actions`} />}>
                  <MoreHorizontal />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setEditing(m)}>
                    <Pencil /> Edit
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setRemoving(m)}>
                    <Trash2 /> Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            }
          />
        ))}
      </div>

      <MaterialViewer material={open} where="country" onClose={() => setOpen(null)} />
      <MaterialDialog
        value={editing}
        subjects={src.subjects}
        maxMb={src.maxUploadMb}
        busy={busy}
        progress={progress}
        description="For the classes you choose, in as many of the country's schools as you like. Schools see it as from the country office."
        onClose={() => setEditing(null)}
        renderClasses={(ids, set) => <CountryClassPicker key={editing && editing !== "new" ? editing.id : "new"} countryId={countryId} schools={src.schools} initial={editing && editing !== "new" ? editing.classes : []} value={ids} onChange={set} />}
        onSave={(d, file) =>
          void run(async () => {
            setProgress(file ? 0 : null);
            try {
              await src.save(editing === "new" ? null : editing, d, file, (p) => setProgress(Math.round(p * 100)));
            } finally {
              setProgress(null);
            }
            toast.success(editing === "new" ? "Material added" : "Material saved");
            setEditing(null);
          })
        }
      />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Delete this material?"
        description="It leaves every school and class it was given to. This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() =>
          void run(async () => {
            await src.remove(removing!);
            toast.success("Material deleted");
            setRemoving(null);
          })
        }
      />
    </div>
  );
}

/** First the schools (with a search and Select all), then their classes by level, each level with Select all across every chosen school. */
function CountryClassPicker({ countryId, schools, initial, value, onChange }: { countryId: ID; schools: { id: ID; name: string; district: string | null }[]; initial: MaterialClass[]; value: ID[]; onChange: (ids: ID[]) => void }) {
  const [picked, setPicked] = useState<ID[]>(() => [...new Set(initial.map((c) => c.schoolId))]);
  const [q, setQ] = useState("");
  const { state, classes } = useCountryClasses(countryId, picked);
  const t = q.trim().toLowerCase();
  const listed = schools.filter((s) => !t || `${s.name} ${s.district ?? ""}`.toLowerCase().includes(t));
  const setSchools = (ids: ID[]) => {
    setPicked(ids);
    // Classes of schools no longer chosen drop out.
    const keep = new Set(classes.filter((c) => ids.includes(c.schoolId)).map((c) => c.id));
    if (value.some((id) => !keep.has(id))) onChange(value.filter((id) => keep.has(id)));
  };
  const allListed = listed.length > 0 && listed.every((s) => picked.includes(s.id));
  return (
    <div className="grid gap-3">
      <div className="rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
          <p className="text-sm font-medium">
            Schools · {picked.length} chosen
          </p>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search schools" aria-label="Search schools" className="ml-auto h-8 w-48" />
        </div>
        <label className="flex items-center gap-2 border-b px-3 py-2 text-sm">
          <Checkbox checked={allListed} onCheckedChange={(c) => setSchools(c ? [...new Set([...picked, ...listed.map((s) => s.id)])] : picked.filter((id) => !listed.some((s) => s.id === id)))} />
          {t ? "Select all shown" : "Select all schools"}
        </label>
        <div className="max-h-48 overflow-y-auto">
          {listed.map((s) => (
            <label key={s.id} className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted/50">
              <Checkbox checked={picked.includes(s.id)} onCheckedChange={(c) => setSchools(c ? [...picked, s.id] : picked.filter((id) => id !== s.id))} />
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
              {s.district && <span className="text-xs text-muted-foreground">{s.district}</span>}
            </label>
          ))}
          {listed.length === 0 && <p className="px-3 py-3 text-sm text-muted-foreground">No schools match your search.</p>}
        </div>
      </div>
      {picked.length === 0 ? (
        <p className="text-sm text-muted-foreground">Choose schools to see their classes.</p>
      ) : state.pending || state.error ? (
        <PageLoading state={state} />
      ) : (
        <ClassGroups groups={groupBy(classes, (c) => c.level)} value={value} onChange={onChange} label={(c) => (picked.length > 1 ? `${c.schoolName} · ${c.name}` : c.name)} empty="The chosen schools have no classes in their current session." />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared: the form, and classes by group
// ---------------------------------------------------------------------------

function groupBy<T>(list: T[], key: (x: T) => string): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
}

function ClassGroups<C extends { id: ID }>({ groups, value, onChange, label, empty }: { groups: [string, C[]][]; value: ID[]; onChange: (ids: ID[]) => void; label: (c: C) => string; empty: string }) {
  const chosen = new Set(value);
  if (!groups.length) return empty ? <p className="text-sm text-muted-foreground">{empty}</p> : null;
  const total = groups.reduce((n, [, list]) => n + list.length, 0);
  return (
    <div className="rounded-lg border">
      <p className="border-b px-3 py-2 text-sm font-medium">
        Classes · {value.length} of {total} chosen
      </p>
      <div className="max-h-64 divide-y overflow-y-auto">
        {groups.map(([group, list]) => {
          const all = list.every((c) => chosen.has(c.id));
          return (
            <div key={group} className="px-3 py-2">
              <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox checked={all} onCheckedChange={(c) => onChange(c ? [...new Set([...value, ...list.map((x) => x.id)])] : value.filter((id) => !list.some((x) => x.id === id)))} />
                {group} · Select all
              </label>
              <div className="mt-1.5 grid gap-1 pl-6 sm:grid-cols-2">
                {list.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={chosen.has(c.id)} onCheckedChange={(on) => onChange(on ? [...value, c.id] : value.filter((id) => id !== c.id))} />
                    <span className="truncate">{label(c)}</span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MaterialDialog({
  value,
  subjects,
  maxMb,
  busy,
  progress,
  description,
  onClose,
  onSave,
  renderClasses,
}: {
  value: ClassMaterialView | "new" | null;
  subjects: { id: ID; name: string }[];
  maxMb: number | null;
  busy: boolean;
  progress: number | null;
  description: string;
  onClose: () => void;
  onSave: (d: MaterialDraft, file: File | null) => void;
  renderClasses: (ids: ID[], set: (ids: ID[]) => void) => React.ReactNode;
}) {
  const blank: MaterialDraft = { type: "video", title: "", description: "", url: "", subjectId: "", classIds: [] };
  const [d, setD] = useState<MaterialDraft>(blank);
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const existing = value && value !== "new" ? value : null;
  const key = value ? (existing?.id ?? "new") : null;
  if (key !== loaded) {
    setLoaded(key);
    setD(existing ? { type: existing.type, title: existing.title, description: existing.description, url: existing.url ?? "", subjectId: existing.subject?.id ?? "", classIds: existing.classes.map((c) => c.id) } : blank);
    setFile(null);
    setErr(null);
  }
  const set = <K extends keyof MaterialDraft>(k: K, v: MaterialDraft[K]) => (setD((x) => ({ ...x, [k]: v })), setErr(null));
  const save = () => {
    if (d.title.trim().length < 2) return setErr("Enter a title");
    if (d.type !== "document" && !/^https?:\/\/\S+$/.test(d.url.trim())) return setErr("Enter a full URL starting with https://");
    if (d.type === "document" && !file && !existing?.fileName) return setErr("Upload the file");
    if (file && maxMb && file.size > maxMb * 1024 * 1024) return setErr(`Files must be ${maxMb} MB or smaller`);
    if (!d.classIds.length) return setErr("Choose at least one class");
    onSave({ ...d, title: d.title.trim(), description: d.description.trim(), url: d.url.trim() }, file);
  };
  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{existing ? "Edit material" : "Add material"}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[65vh] gap-4 overflow-y-auto pr-1">
          {!existing && (
            <div className="grid grid-cols-3 gap-2">
              {TYPES.map((t) => {
                const M = contentMeta({ type: t.type });
                return (
                  <button key={t.type} type="button" onClick={() => set("type", t.type)} className={cn("flex flex-col items-center gap-1 rounded-lg border p-2 text-center text-xs", d.type === t.type ? "border-primary bg-accent" : "hover:bg-muted")}>
                    <M.icon className={cn("size-5", M.color)} />
                    {t.label}
                  </button>
                );
              })}
            </div>
          )}
          <Field label="Title" htmlFor="cm-title" required>
            <Input id="cm-title" value={d.title} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field label="Description" htmlFor="cm-desc">
            <Input id="cm-desc" value={d.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
          {d.type !== "document" && (
            <Field label={d.type === "video" ? "Video URL" : "Link"} htmlFor="cm-url" required hint={d.type === "video" ? "YouTube, Vimeo or an MP4 link. Video files are too large to upload." : undefined}>
              <Input id="cm-url" value={d.url} onChange={(e) => set("url", e.target.value)} placeholder="https://" />
            </Field>
          )}
          {d.type === "document" && (
            <Field label="File" htmlFor="cm-file" required hint={`${maxMb ? `Up to ${maxMb} MB. ` : ""}PDF, Word, Excel, an image or a text file.${existing?.fileName ? ` Current: ${existing.fileName}` : ""}`}>
              <Input id="cm-file" type="file" accept={DOCUMENT_ACCEPT} onChange={(e) => (setFile(e.target.files?.[0] ?? null), setErr(null))} />
            </Field>
          )}
          <Field label="Subject" htmlFor="cm-subject" hint="Optional. With a subject, it also shows in that subject's course for the classes chosen.">
            <AppSelect id="cm-subject" value={d.subjectId || "none"} onChange={(v) => set("subjectId", v === "none" ? "" : v)} options={[{ value: "none", label: "No subject" }, ...subjects.map((s) => ({ value: s.id, label: s.name }))]} />
          </Field>
          {renderClasses(d.classIds, (ids) => set("classIds", ids))}
          {err && <p className="text-sm text-destructive">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={save}>
            {progress !== null ? `Uploading… ${progress}%` : busy ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Inside a course
// ---------------------------------------------------------------------------

/** Class materials with the course's subject for its class (spec section 25.4), after the course's own sections. They don't count in progress. */
export function CourseClassMaterials({ materials }: { materials: ClassMaterialView[] }) {
  const [open, setOpen] = useState<ClassMaterialView | null>(null);
  if (!materials.length) return null;
  return (
    <section className="space-y-2">
      <div>
        <h2 className="text-lg font-semibold">Class materials</h2>
        <p className="text-sm text-muted-foreground">Videos, documents and links for your class from your school and the country office.</p>
      </div>
      {materials.map((m) => (
        <MaterialRow key={m.id} m={m} showFrom onOpen={() => setOpen(m)} />
      ))}
      <MaterialViewer material={open} where="school" onClose={() => setOpen(null)} />
    </section>
  );
}
