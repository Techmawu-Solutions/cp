"use client";

import { Suspense, useMemo, useState } from "react";
import { Check, ChevronsUpDown, ExternalLink, PackagePlus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { EmptyState } from "@/components/common/empty-state";
import { PageLoading } from "@/components/api/load-state";
import { toCourse, useApiCourses } from "@/lib/api/courses";
import { usesApi } from "@/lib/api/mode";
import { useApiSchools } from "@/lib/api/schools";
import { useApiWorkspace } from "@/lib/api/workspace";
import { loadState } from "@/lib/sources/load";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ContentDialog } from "@/components/course/module-list";
import { PageHeader } from "@/components/common/page-header";
import { UrlTabs } from "@/components/common/url-tabs";
import { DataTable } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { RequirePermission } from "@/components/layout/app-shell";
import { CONTENT_META, contentMeta } from "@/components/course/content-meta";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/lib/session";
import { ScormExportButton } from "@/components/course/scorm-export";
import { fmtDate } from "@/lib/helpers";
import type { Course } from "@/lib/types";

export default function PlatformContentPage() {
  return (
    <RequirePermission perm="courses.view">
      <PageHeader title="Content" description="Courses and learning content across all schools." breadcrumbs={[{ label: "Content" }]} />
      <Suspense>
        <Content />
      </Suspense>
    </RequirePermission>
  );
}

/** On the server, one school's courses at a time; the demo lists every school's. */
const Content = usesApi("school") ? ServerBody : Body;

function Body() {
  const db = useStore();
  const me = useCurrentUser();
  const school = (id: string) => db.schools.find((s) => s.id === id)?.shortName;
  const course = (id: string) => db.courses.find((c) => c.id === id);
  const teacher = (id: string) => {
    const t = db.teachers.find((x) => x.id === id);
    return t ? `${t.title} ${t.lastName}` : "—";
  };
  // SCORM packages are added here by the Super Administrator, not by teachers (spec section 26.2).
  const [scormFor, setScormFor] = useState<Course | null>(null);
  const canAddScorm = !!me?.can(["scorm.upload"]) && !!me?.can("content.create");
  const schoolFilter = { key: "school", label: "Schools", options: db.schools.filter((s) => db.courses.some((c) => c.schoolId === s.id)).map((s) => ({ value: s.id, label: s.name })), predicate: (r: { schoolId?: string; courseId?: string }, v: string) => (r.schoolId ?? course(r.courseId!)?.schoolId) === v };
  return (
    <>
    {scormFor && <ContentDialog course={scormFor} value={{ moduleId: "" }} onClose={() => setScormFor(null)} types={["scorm"]} pickSection title="Add SCORM package" />}
    <UrlTabs tabs={[{ value: "courses", label: "Courses" }, { value: "resources", label: "Resources" }, { value: "library", label: "Content Library" }]}>
      {(tab) =>
        tab === "courses" ? (
          <DataTable
            rows={db.courses.filter((c) => db.academicSessions.find((s) => s.id === c.sessionId)?.status === "active")}
            search={(c) => c.title}
            filters={[schoolFilter]}
            columns={[
              { key: "title", header: "Course", sort: (c) => c.title, cell: (c) => <span className="font-medium">{c.title}</span> },
              { key: "school", header: "School", cell: (c) => school(c.schoolId) },
              { key: "teacher", header: "Teacher", cell: (c) => teacher(c.teacherId) },
              { key: "modules", header: "Modules", sort: (c) => db.modules.filter((m) => m.courseId === c.id).length, cell: (c) => db.modules.filter((m) => m.courseId === c.id).length, className: "tabular-nums" },
              { key: "items", header: "Items", sort: (c) => db.contents.filter((m) => m.courseId === c.id).length, cell: (c) => db.contents.filter((m) => m.courseId === c.id).length, className: "tabular-nums" },
              ...(canAddScorm || me?.can("scorm.export")
                ? [
                    {
                      key: "scorm",
                      header: "SCORM",
                      cell: (c: Course) => (
                        <span className="flex gap-1.5">
                          {canAddScorm && (
                            <Button size="xs" variant="outline" onClick={(e) => (e.stopPropagation(), setScormFor(c))}>
                              <PackagePlus /> Add SCORM
                            </Button>
                          )}
                          {me?.can("scorm.export") && <ScormExportButton course={c} size="xs" />}
                        </span>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        ) : (
          <DataTable
            rows={tab === "resources" ? db.contents.filter((c) => c.type === "link") : db.contents}
            search={(c) => `${c.title} ${c.url ?? ""}`}
            filters={[schoolFilter, ...(tab === "library" ? [{ key: "type", label: "Types", options: Object.entries(CONTENT_META).map(([k, v]) => ({ value: k, label: v.label })), predicate: (c: { type: string }, v: string) => c.type === v }] : [])]}
            columns={[
              {
                key: "title",
                header: "Item",
                sort: (c) => c.title,
                cell: (c) => {
                  const M = contentMeta(c);
                  return (
                    <span className="flex items-center gap-2">
                      <M.icon className={`size-4 ${M.color}`} />
                      <span className="font-medium">{c.title}</span>
                    </span>
                  );
                },
              },
              { key: "type", header: "Type", cell: (c) => contentMeta(c).label },
              { key: "course", header: "Course", cell: (c) => course(c.courseId)?.title },
              { key: "school", header: "School", cell: (c) => school(course(c.courseId)?.schoolId ?? "") },
              ...(tab === "resources"
                ? [{ key: "url", header: "URL", cell: (c: (typeof db.contents)[number]) => (<a href={c.url} target="_blank" rel="noreferrer" className="inline-flex max-w-64 items-center gap-1 truncate text-primary hover:underline" onClick={(e) => e.stopPropagation()}>{c.url?.replace(/^https?:\/\//, "")}<ExternalLink className="size-3 shrink-0" /></a>) }]
                : [{ key: "date", header: "Added", sort: (c: (typeof db.contents)[number]) => c.createdAt, cell: (c: (typeof db.contents)[number]) => fmtDate(c.createdAt) }]),
              { key: "status", header: "Status", cell: (c) => <StatusBadge status={c.published ? "published" : "draft"} /> },
            ]}
          />
        )
      }
    </UrlTabs>
    </>
  );
}

/**
 * The Super Administrator's courses on the server (spec section 26.2): choose a
 * school, then add a SCORM package to any of its courses in its active session.
 */
function ServerBody() {
  const me = useCurrentUser();
  const schools = useApiSchools();
  const [schoolId, setSchoolId] = useState<string | null>(null);
  const ws = useApiWorkspace(schoolId);
  const sessionId = ws.data?.active_session?.id ?? null;
  const courses = useApiCourses(schoolId, sessionId);
  const [scormFor, setScormFor] = useState<Course | null>(null);
  const canAddScorm = !!me?.can(["scorm.upload"]) && !!me?.can("content.create");
  const canExport = !!me?.can("scorm.export");
  const rows = (courses.data ?? []).map((c) => ({ id: c.id, api: c, course: toCourse({ schoolId: schoolId!, sessionId: sessionId! }, c) }));
  const state = loadState(true, ws.isFetched && !sessionId ? ws : courses);

  return (
    <div className="space-y-4">
      {scormFor && <ContentDialog course={scormFor} value={{ moduleId: "" }} onClose={() => setScormFor(null)} types={["scorm"]} pickSection title="Add SCORM package" />}
      <div className="max-w-md">
        <ServerSchoolPicker schools={(schools.data ?? []).filter((s) => s.kind !== "vacation").map((s) => ({ id: s.id, name: s.name }))} value={schoolId} onChange={setSchoolId} />
      </div>
      {!schoolId ? (
        <EmptyState title="Choose a school" description="Its courses in the active session are listed here, where you can add SCORM packages to them or export them as SCORM." />
      ) : state.pending || state.error ? (
        <PageLoading state={state} />
      ) : !sessionId ? (
        <EmptyState title="No active session" description="This school has no active academic session, so it has no courses to add to yet." />
      ) : (
        <DataTable
          rows={rows}
          search={(r) => `${r.api.title} ${r.api.teacher.name}`}
          columns={[
            { key: "title", header: "Course", sort: (r) => r.api.title, cell: (r) => <span className="font-medium">{r.api.title}</span> },
            { key: "teacher", header: "Teacher", cell: (r) => r.api.teacher.name },
            { key: "modules", header: "Sections", sort: (r) => r.api.counts.sections, cell: (r) => r.api.counts.sections, className: "tabular-nums" },
            { key: "items", header: "Items", sort: (r) => r.api.counts.items, cell: (r) => r.api.counts.items, className: "tabular-nums" },
            ...(canAddScorm || canExport
              ? [
                  {
                    key: "scorm",
                    header: "SCORM",
                    cell: (r: (typeof rows)[number]) => (
                      <span className="flex gap-1.5">
                        {canAddScorm && (
                          <Button size="xs" variant="outline" onClick={(e) => (e.stopPropagation(), setScormFor(r.course))}>
                            <PackagePlus /> Add SCORM
                          </Button>
                        )}
                        {canExport && <ScormExportButton course={r.course} size="xs" />}
                      </span>
                    ),
                  },
                ]
              : []),
          ]}
        />
      )}
    </div>
  );
}

/** A searchable list of the platform's schools. */
function ServerSchoolPicker({ schools, value, onChange }: { schools: { id: string; name: string }[]; value: string | null; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const sorted = useMemo(() => [...schools].sort((a, b) => a.name.localeCompare(b.name)), [schools]);
  const selected = sorted.find((s) => s.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label="School"
            className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
          />
        }
      >
        <span className={cn("truncate", !selected && "text-muted-foreground")}>{selected?.name ?? "Choose a school"}</span>
        <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent className="w-max max-w-[min(32rem,var(--available-width))] min-w-[max(18rem,var(--anchor-width))] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search schools…" />
          <CommandList>
            <CommandEmpty>No school matches.</CommandEmpty>
            <CommandGroup>
              {sorted.map((s) => (
                <CommandItem key={s.id} value={`${s.name} ${s.id}`} onSelect={() => (onChange(s.id), setOpen(false))}>
                  <Check className={cn("size-4", s.id === value ? "opacity-100" : "opacity-0")} />
                  {s.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
