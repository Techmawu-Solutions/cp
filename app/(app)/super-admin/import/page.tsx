"use client";

import { Suspense, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { PageHeader } from "@/components/common/page-header";
import { UrlTabs } from "@/components/common/url-tabs";
import { AppSelect } from "@/components/common/app-select";
import { EmptyState } from "@/components/common/empty-state";
import { RequirePermission } from "@/components/layout/app-shell";
import { ProgrammeImport, StudentImport, studentImportHelp, SubjectImport, TeacherImport, TemplateButton, programmeTemplate, studentTemplate, subjectTemplate, teacherTemplate } from "@/components/admin/bulk-imports";
import { categoriesShort } from "@/lib/school-meta";
import { DEFAULT_COUNTRY, countryById } from "@/lib/data/geography";
import { useCurrentUser } from "@/lib/session";
import { PageLoading } from "@/components/api/load-state";
import { API_MODE, pageOnServer } from "@/lib/api/mode";
import { useImportTarget } from "@/lib/sources/import-target";
import { useCountryChoices } from "@/lib/sources/platform-catalogue";
import { studentRules } from "@/lib/students";
import type { ID, School } from "@/lib/types";
import { cn } from "@/lib/utils";

type Tab = "students" | "teachers" | "subjects" | "programmes";
const TAB_PERM: Record<Tab, string> = { students: "students.import", teachers: "teachers.create", subjects: "subjects.create", programmes: "programmes.create" };

/**
 * Super Administrator bulk imports from CSV or Excel (spec section 23.1): students and teachers
 * into any school of a chosen country; programmes and subjects into that country's catalogue,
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
  const needsSchool = tab === "students" || tab === "teachers";
  const allowed = !!me?.can(TAB_PERM[tab]);

  const copy: Record<Tab, { title: string; text: string }> = {
    students: { title: "Import Students", text: "Choose the country and school, then upload a CSV or Excel file of its students. They're placed into the chosen session's classes by class name. The columns depend on the school's level, so choose the school before downloading the template." },
    teachers: { title: "Import Teachers", text: "Choose the country and school, then upload a CSV or Excel file of its teachers. Each is invited by email; blank staff IDs are generated. Assign subjects and classes afterwards." },
    subjects: { title: "Import Subjects", text: `Add subjects to ${country.name}'s catalogue, which every school in ${country.name} chooses from. Each country has its own catalogue; codes or names already in it are skipped as duplicates.` },
    programmes: { title: "Import Programmes", text: `Add programmes to ${country.name}'s catalogue, which every school in ${country.name} chooses from. Each country has its own catalogue; codes or names already in it are skipped as duplicates.` },
  };
  const template = () => {
    if (tab === "students") studentTemplate(studentRules(school!), sessionClasses);
    else if (tab === "teachers") teacherTemplate();
    else if (tab === "subjects") subjectTemplate();
    else programmeTemplate();
  };

  return (
    <>
      <PageHeader title={copy[tab].title} description={copy[tab].text} breadcrumbs={[{ label: "Import Data" }, { label: copy[tab].title.replace("Import ", "") }]} actions={(tab !== "students" || school) && <TemplateButton onClick={template} />} />
      {!allowed ? (
        <EmptyState title="You don't have access to this page" description="Your role doesn't include the permission needed for this page. A Super Administrator can grant it under Access Control → Permissions." />
      ) : (
        <>
          <Card className="mb-4">
            <CardContent className={cn("grid gap-4 md:items-end", tab === "students" ? "md:grid-cols-[220px_1fr_260px]" : "md:grid-cols-[220px_1fr]")}>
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
                {tab === "students" && (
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
