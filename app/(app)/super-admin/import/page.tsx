"use client";

import { Suspense, useState } from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { PageHeader } from "@/components/common/page-header";
import { UrlTabs } from "@/components/common/url-tabs";
import { AppSelect } from "@/components/common/app-select";
import { EmptyState } from "@/components/common/empty-state";
import { RequirePermission } from "@/components/layout/app-shell";
import { CataloguePicker } from "@/components/academic/catalogue-picker";
import { CatalogueItemDialog } from "@/components/admin/catalogue-item-dialog";
import { ClassImport, ProgrammeImport, StudentImport, studentImportHelp, SubjectImport, TeacherImport, TemplateButton, classTemplate, programmeTemplate, studentTemplate, subjectTemplate, teacherTemplate } from "@/components/admin/bulk-imports";
import { categoriesShort } from "@/lib/school-meta";
import { DEFAULT_COUNTRY, countryById } from "@/lib/data/geography";
import { useCurrentUser } from "@/lib/session";
import { PageLoading } from "@/components/api/load-state";
import { API_MODE, pageOnServer } from "@/lib/api/mode";
import { useImportTarget } from "@/lib/sources/import-target";
import { useSessionSetup, type SessionSetup } from "@/lib/sources/class-import";
import { useCountryChoices, usePlatformCatalogue } from "@/lib/sources/platform-catalogue";
import { studentRules } from "@/lib/students";
import type { ID, School } from "@/lib/types";
import { cn } from "@/lib/utils";

type Tab = "students" | "teachers" | "classes" | "subjects" | "programmes";
const TAB_PERM: Record<Tab, string> = { students: "students.import", teachers: "teachers.create", classes: "classes.create", subjects: "subjects.create", programmes: "programmes.create" };

/**
 * Super Administrator bulk imports from Excel (spec section 23.1): students, teachers
 * and classes into any school of a chosen country; programmes and subjects into that country's catalogue,
 * which its schools choose from.
 */
export default function SuperAdminImportPage() {
  return (
    <RequirePermission perm={Object.values(TAB_PERM)}>
      <Suspense>
        <UrlTabs
          tabs={[
            { value: "students", label: "Students" },
            { value: "teachers", label: "Teachers" },
            { value: "classes", label: "Classes" },
            { value: "subjects", label: "Subjects" },
            { value: "programmes", label: "Programmes" },
          ]}
        >
          {(tab) => <ImportTab key={tab} tab={tab as Tab} />}
        </UrlTabs>
      </Suspense>
    </RequirePermission>
  );
}

function ImportTab({ tab }: { tab: Tab }) {
  const me = useCurrentUser();
  const countries = useCountryChoices();
  // Every import starts from a country: its schools, or its own catalogue (spec section 23.1).
  const [countryId, setCountryId] = useState<ID>(DEFAULT_COUNTRY);
  const country = countryById(countryId)!;

  const [schoolId, setSchoolId] = useState<ID | undefined>();
  const [chosenSession, setChosenSession] = useState<ID | undefined>();

  const { schools, school, opening, sessions, sessionId, classes: sessionClasses } = useImportTarget(countryId, schoolId, chosenSession);
  const bySession = tab === "students" || tab === "classes";
  const needsSchool = bySession || tab === "teachers";
  const setup = useSessionSetup(tab === "classes" && schoolId ? schoolId : null, tab === "classes" ? (sessionId ?? null) : null);
  const [adding, setAdding] = useState(false);
  const catalogue = usePlatformCatalogue(needsSchool ? null : countryId);
  const allowed = !!me?.can(TAB_PERM[tab]);

  const copy: Record<Tab, { title: string; text: string }> = {
    students: { title: "Import Students", text: "Choose the country and school, then upload an Excel file of its students. They're placed into the chosen session's classes by class name. The columns depend on the school's level, so choose the school before downloading the template." },
    teachers: { title: "Import Teachers", text: "Choose the country and school, then upload an Excel file of its teachers. Each is invited by email; blank staff IDs are generated. Assign subjects and classes afterwards." },
    classes: { title: "Import Classes", text: "Choose the country, school and session, add the programmes the school offers, then upload an Excel file of its classes. The template has lists of the school's own year groups, programmes and teachers." },
    subjects: { title: "Import Subjects", text: `Add subjects to ${country.name}'s catalogue, which every school in ${country.name} chooses from. Each country has its own catalogue; codes or names already in it are skipped as duplicates.` },
    programmes: { title: "Import Programmes", text: `Add programmes to ${country.name}'s catalogue, which every school in ${country.name} chooses from. Each country has its own catalogue; codes or names already in it are skipped as duplicates.` },
  };
  const template = () => {
    if (tab === "students") studentTemplate(studentRules(school!), sessionClasses);
    else if (tab === "teachers") teacherTemplate();
    else if (tab === "classes") classTemplate(setup);
    else if (tab === "subjects") subjectTemplate();
    else programmeTemplate();
  };

  return (
    <>
      <PageHeader title={copy[tab].title} description={copy[tab].text} breadcrumbs={[{ label: "Import Data" }, { label: copy[tab].title.replace("Import ", "") }]} actions={
          allowed && (
            <>
              {!needsSchool && (
                <Button onClick={() => setAdding(true)} disabled={catalogue.state.pending || !!catalogue.state.error}>
                  <Plus /> {tab === "programmes" ? "Add one programme" : "Add one subject"}
                </Button>
              )}
              {(tab === "classes" ? school && setup.programmes.length > 0 : tab !== "students" || school) && <TemplateButton onClick={template} />}
            </>
          )
        }
      />
      {!needsSchool && <CatalogueItemDialog kind={tab === "programmes" ? "programme" : "subject"} catalogue={catalogue} value={adding ? "new" : null} onClose={() => setAdding(false)} />}
      {!allowed ? (
        <EmptyState title="You don't have access to this page" description="Your role doesn't include the permission needed for this page. A Super Administrator can grant it under Access Control → Permissions." />
      ) : (
        <>
          <Card className="mb-4">
            <CardContent className={cn("grid gap-4 md:items-end", bySession ? "md:grid-cols-[220px_1fr_260px]" : "md:grid-cols-[220px_1fr]")}>
              <div className="space-y-2">
                <Label>Country</Label>
                <AppSelect aria-label="Country" value={countryId} onChange={(id) => (setCountryId(id), setSchoolId(undefined), setChosenSession(undefined))} options={countries.map((c) => ({ value: c.id, label: c.name }))} />
              </div>
              {needsSchool ? (
                <div className="space-y-2">
                  <Label>School</Label>
                  <SchoolSelect options={schools.rows} value={schoolId} onChange={(id) => (setSchoolId(id), setChosenSession(undefined))} />
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Imported into {country.name}&apos;s catalogue. Schools in other countries don&apos;t see these entries.</p>
              )}
                {bySession && (
                  <div className="space-y-2">
                    <Label>Academic session</Label>
                    <AppSelect
                      value={sessionId}
                      onChange={setChosenSession}
                      disabled={!sessions.length}
                      placeholder={school ? "No sessions yet" : "Select a school first"}
                      options={sessions.map((s) => ({ value: s.id, label: `${s.label}${s.active ? " (active)" : ""}` }))}
                    />
                  </div>
                )}
            </CardContent>
          </Card>

          {needsSchool && (schools.pending || schools.error) ? (
            <PageLoading state={schools} />
          ) : needsSchool && schoolId && (opening.pending || opening.error) ? (
            <PageLoading state={opening} />
          ) : needsSchool && !school ? (
            <EmptyState title="Choose a school" description={`Pick the school in ${country.name} the file belongs to. Records are created inside that school only.`} />
          ) : tab === "students" ? (
            <>
              <p className="mb-3 text-sm text-muted-foreground">{studentImportHelp(studentRules(school!))}</p>
              {!sessionId && <p className="mb-3 text-sm text-amber-700 dark:text-amber-400">This school has no academic session yet, so students are created without a class. Place them once its sessions are set up.</p>}
              <StudentImport key={`${schoolId}:${sessionId}`} schoolId={schoolId!} sessionId={sessionId ?? null} classes={sessionClasses} viewHref={open("/super-admin/users?role=student")} />
            </>
          ) : tab === "teachers" ? (
            <TeacherImport key={schoolId} schoolId={schoolId!} viewHref={open("/super-admin/users?role=teacher")} />
          ) : tab === "classes" ? (
            !sessionId ? (
              <EmptyState title="No academic session yet" description="Classes belong to a session. The school's administrator creates one under Academic Sessions." />
            ) : setup.state.pending || setup.state.error ? (
              <PageLoading state={setup.state} />
            ) : (
              <>
                <Offered schoolId={schoolId!} school={school!} sessionId={sessionId} setup={setup} />
                {setup.programmes.length > 0 && <ClassImport key={`${schoolId}:${sessionId}`} schoolId={schoolId!} sessionId={sessionId} viewHref={open("/super-admin/academic?tab=classes")} />}
              </>
            )
          ) : tab === "subjects" ? (
            <SubjectImport key={countryId} countryId={countryId} viewHref="/super-admin/catalogue?tab=subjects" />
          ) : (
            <ProgrammeImport key={countryId} countryId={countryId} viewHref="/super-admin/catalogue?tab=programmes" />
          )}
        </>
      )}
    </>
  );
}

/** The programmes and subjects the school offers in the session, chosen for it from its country's catalogue (spec section 23.3). A class needs a programme, so they come first. */
function Offered({ schoolId, school, sessionId, setup }: { schoolId: ID; school: School; sessionId: ID; setup: SessionSetup }) {
  const me = useCurrentUser();
  const [picking, setPicking] = useState<"programme" | "subject" | null>(null);
  const { programmes, subjects } = setup;
  const names = (rows: { name: string }[]) => rows.map((r) => r.name).join(", ");
  return (
    <Card className="mb-4">
      <CardContent className="space-y-4">
        {(
          [
            { kind: "programme", title: "Programmes", rows: programmes, none: "None yet. Add the programmes the school offers before importing its classes.", add: "Add programmes" },
            { kind: "subject", title: "Subjects", rows: subjects, none: "None yet.", add: "Add subjects" },
          ] as const
        ).map((x) => (
          <div key={x.kind} className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-60">
              <p className="text-sm font-medium">
                <span>{x.title}</span> {x.rows.length > 0 && <span className="text-muted-foreground tabular-nums">({x.rows.length})</span>}
              </p>
              <p className="text-sm text-muted-foreground">{x.rows.length ? names(x.rows) : x.none}</p>
            </div>
            {me?.can(TAB_PERM[`${x.kind}s`]) && (
              <Button variant="outline" size="sm" onClick={() => setPicking(x.kind)}>
                <Plus /> {x.add}
              </Button>
            )}
          </div>
        ))}
      </CardContent>
      {picking && (
        <CataloguePicker
          kind={picking}
          open
          onOpenChange={(o) => !o && setPicking(null)}
          schoolId={schoolId}
          schoolName={school.name}
          sessionId={sessionId}
          existingCatalogueIds={new Set((picking === "programme" ? programmes : subjects).map((r) => r.catalogueId))}
          programmeCodes={programmes.map((p) => p.code)}
          schoolCategories={school.categories}
        />
      )}
    </Card>
  );
}

/** A link to what was imported, where that page is open. */
const open = (href: string) => (!API_MODE || pageOnServer(href.split("?")[0]!) ? href : undefined);

/** Searchable list of one country's schools (not Vacation Classes, which its coordinator manages). */
function SchoolSelect({ options, value, onChange }: { options: School[]; value?: ID; onChange: (id: ID | undefined) => void }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
          />
        }
      >
        <span className={cn("truncate", !selected && "text-muted-foreground")}>{selected ? `${selected.name} · ${categoriesShort(selected.categories)}` : `Search ${options.length} schools…`}</span>
        <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent className="w-max max-w-[min(32rem,var(--available-width))] min-w-[max(18rem,var(--anchor-width))] p-0" align="start">
        <Command>
          <CommandInput placeholder="School name or code…" />
          <CommandList>
            <CommandEmpty>No school found.</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem
                  key={o.id}
                  value={`${o.name} ${o.shortName} ${o.waecCode} ${o.emisCode}`}
                  onSelect={() => {
                    onChange(o.id);
                    setOpen(false);
                  }}
                >
                  <span className="min-w-0 flex-1 break-words">{o.name}</span>
                  <span className="text-xs text-muted-foreground">{categoriesShort(o.categories)}</span>
                  <Check className={cn("size-4", o.id === value ? "opacity-100" : "opacity-0")} />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
