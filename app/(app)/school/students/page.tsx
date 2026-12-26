"use client";

import { StudentName } from "@/components/common/student-name";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Upload, ArrowRightLeft, KeyRound, LogIn } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { DataTable, type TableQuery } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { StatusBadge } from "@/components/common/status-badge";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { StudentForm, type StudentValues } from "@/components/forms/people-forms";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { SchoolUsernameBanner } from "@/components/school/username-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/api/load-state";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { useCurrentUser, useScope } from "@/lib/session";
import { slipCount, type SlipTarget } from "@/lib/sources/slips";
import { useStudentsSource } from "@/lib/sources/students";
import { useRun } from "@/lib/use-run";
import { SignInSlipsDialog } from "@/components/school/sign-in-slips";
import { AdmitTransferDialog } from "@/components/school/student-moves";

/** Student management (spec section 22). */
export default function StudentsPage() {
  return (
    <RequirePermission perm="students.view">
      <Suspense>
        <Students />
      </Suspense>
    </RequirePermission>
  );
}

function Students() {
  const { schoolId, school, sessionId } = useScope();
  const [query, setQuery] = useState<TableQuery>({ search: "", filters: {}, sort: { key: "name", dir: "asc" }, page: 0 });
  // Another session has its own students: start again at its first page.
  const [shownSession, setShownSession] = useState(sessionId);
  if (shownSession !== sessionId) {
    setShownSession(sessionId);
    setQuery({ ...query, page: 0 });
  }
  const { state, rows, remote, pageSize, unplaced, waiting, classes, form, create, assign, exportRows, onExported } = useStudentsSource(query);
  const [busy, run] = useRun();
  const me = useCurrentUser();
  const router = useRouter();
  const editable = useSessionEditable();
  // The side menu and the import page open the form with ?add=1.
  const params = useSearchParams();
  const canAdd = editable && !!me?.can("students.create");
  const creating = canAdd && params.get("add") === "1";
  const setCreating = (open: boolean) => (open ? router.push("/school/students?add=1", { scroll: false }) : router.replace("/school/students", { scroll: false }));
  const [admitting, setAdmitting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [moveOpen, setMoveOpen] = useState(false);
  const [slipsFor, setSlipsFor] = useState<SlipTarget | null>(null);
  const [same, setSame] = useState<{ values: StudentValues; question: string } | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [autoEnroll, setAutoEnroll] = useState(true);

  const add = (values: StudentValues, differentPerson?: boolean) =>
    run(async () => {
      const done = await create(values, differentPerson);
      if ("ask" in done) return setSame({ values, question: done.ask });
      toast.success(`${values.firstName} ${values.lastName} added`);
      router.replace(`/school/students/${done.id}`);
    });

  if (state.pending || state.error) return <PageLoading state={state} />;

  return (
    <>
      <PageHeader
        title="Students"
        description={`Students placed in classes${unplaced ? `, plus ${unplaced} new students not yet in a class` : ""}.`}
        breadcrumbs={[{ label: "Students" }]}
        actions={
          editable && (
            <>
              {me?.can("students.import") && (
                <LinkButton href="/school/students/import" variant="outline">
                  <Upload /> Import
                </LinkButton>
              )}
              {me?.can("students.transfer") && (
                <Button variant="outline" onClick={() => setAdmitting(true)}>
                  <LogIn /> Admit transfer student
                </Button>
              )}
              {canAdd && (
                <Button onClick={() => setCreating(true)}>
                  <Plus /> Add student
                </Button>
              )}
            </>
          )
        }
      />
      <SessionBanner />
      {schoolId && <SchoolUsernameBanner schoolId={schoolId} />}
      {waiting.count > 0 && me?.can("users.update") && (
        <Alert className="mb-4">
          <KeyRound />
          <AlertTitle>{waiting.count === 1 ? "1 student needs a sign-in slip" : `${waiting.count} students need a sign-in slip`}</AlertTitle>
          <AlertDescription>
            <p>They have no email address, so they can&apos;t be invited. A printed slip gives each one a username and a one-time code.</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => setSlipsFor(waiting.target)}>
              Create sign-in slips
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <DataTable
        rows={rows}
        remote={remote && { ...remote, query, onQuery: setQuery }}
        pageSize={pageSize}
        search={(s) => `${s.firstName} ${s.lastName} ${s.studentNumber} ${s.schoolUsername ?? ""} ${s.platformUsername} ${s.indexNumber ?? ""} ${s.jhsIndexNumber ?? ""} ${s.schoolSystemId ?? ""}`}
        searchPlaceholder="Search name, ID, index number or username…"
        onRowClick={(s) => router.push(`/school/students/${s.id}`)}
        selectable={editable}
        selected={selected}
        onSelectedChange={setSelected}
        initialSort={{ key: "name", dir: "asc" }}
        filters={[
          { key: "level", label: "Year groups", options: [...new Set(classes.map((c) => c.level))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((l) => ({ value: l, label: l })), predicate: (s, v) => s.level === v },
          { key: "class", label: "Classes", options: [{ value: "__none", label: "Not in a class" }, ...classes.map((c) => ({ value: c.id, label: c.name }))], predicate: (s, v) => (v === "__none" ? !s.className : s.className === classes.find((c) => c.id === v)?.name) },
          { key: "status", label: "Statuses", options: [{ value: "active", label: "Current" }, { value: "transferred", label: "Transferred" }, { value: "withdrawn", label: "Withdrawn" }, { value: "graduated", label: "Graduated" }], predicate: (s, v) => s.status === v },
          { key: "gender", label: "Genders", options: [{ value: "F", label: "Female" }, { value: "M", label: "Male" }], predicate: (s, v) => s.gender === v },
          { key: "signin", label: "Sign-in", options: [{ value: "slip", label: "Needs a sign-in slip" }, { value: "never", label: "Never signed in" }], predicate: (s, v) => (v === "slip" ? s.needsSlip : !s.lastActive) },
        ]}
        toolbar={
          <>
            {selected.size > 0 && editable && (
              <Button variant="outline" onClick={() => setMoveOpen(true)}>
                <ArrowRightLeft /> Assign {selected.size} to class
              </Button>
            )}
            {selected.size > 0 && me?.can("users.update") && (
              <Button variant="outline" onClick={() => setSlipsFor({ ids: [...selected] })}>
                <KeyRound /> {`Sign-in slips (${selected.size})`}
              </Button>
            )}
            {me?.can("students.export") && (
              <ExportButton
                filename={`students-${school?.shortName}`}
                header={["Student ID", "School ID", "Index number", form.rulesFor("").exam.name, "Admission year", "School username", "Platform username", "First name", "Last name", "Gender", "Date of birth", "Year group", "Class", "Guardian", "Guardian phone"]}
                rows={async () => (await exportRows()).map((s) => [s.studentNumber, s.schoolSystemId ?? "", s.indexNumber ?? "", s.jhsIndexNumber ?? "", s.admissionYear ?? "", s.hasSchoolUsername ? (s.schoolUsername ?? "") : "", s.platformUsername, s.firstName, s.lastName, s.gender, s.dateOfBirth, s.level ?? "", s.className ?? "", s.guardianName, s.guardianPhone])}
                onExported={onExported}
              />
            )}
          </>
        }
        emptyTitle="No students in this session"
        emptyAction={
          editable && (
            <div className="flex flex-wrap justify-center gap-2">
              {canAdd && <Button onClick={() => setCreating(true)}>Add student</Button>}
              {me?.can("students.import") && (
                <LinkButton href="/school/students/import" variant="outline">
                  Import students
                </LinkButton>
              )}
            </div>
          )
        }
        columns={[
          { key: "name", header: "Student", sort: (s) => `${s.lastName} ${s.firstName}`, cell: (s) => (s.status === "active" ? <StudentName student={s} /> : <span className="flex items-center gap-2"><StudentName student={s} /><StatusBadge status={s.status} /></span>) },
          { key: "num", header: "Student ID", sort: (s) => s.studentNumber, cell: (s) => <code className="text-xs">{s.studentNumber}</code> },
          { key: "index", header: "Index no.", sort: (s) => s.indexNumber ?? "", cell: (s) => (s.indexNumber ? <code className="text-xs tracking-wide">{s.indexNumber}</code> : <span className="text-xs text-muted-foreground">Not recorded</span>) },
          {
            key: "username",
            header: "Username",
            sort: (s) => s.hasSchoolUsername ? (s.schoolUsername ?? "") : `~${s.platformUsername}`,
            cell: (s) => (
              <div className="leading-tight">
                {s.hasSchoolUsername ? <code className="text-xs">{s.schoolUsername}</code> : <span className="text-xs text-muted-foreground">No school username</span>}
                <p className="text-[11px] text-muted-foreground">Platform: {s.platformUsername}</p>
              </div>
            ),
          },
          { key: "class", header: "Class", sort: (s) => s.className ?? "~", cell: (s) => (s.className ? <div className="leading-tight" data-no-translate>{s.className}{s.level && s.level !== s.className && <p className="text-[11px] text-muted-foreground">{s.level}</p>}</div> : <StatusBadge tone="amber">Unplaced</StatusBadge>) },
          { key: "gender", header: "Gender", cell: (s) => (s.gender === "M" ? "Male" : "Female") },
          { key: "subjects", header: "Subjects", sort: (s) => s.subjectCount, cell: (s) => s.subjectCount, className: "tabular-nums" },
          { key: "active", header: "Last active", sort: (s) => s.lastActive ?? "", cell: (s) => (s.lastActive ? <span className="text-xs text-muted-foreground">{new Date(s.lastActive).toLocaleDateString("en-GB")}</span> : s.needsSlip ? <StatusBadge tone="amber">Needs slip</StatusBadge> : <StatusBadge status="invited" />) },
        ]}
      />

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add student</DialogTitle>
            <DialogDescription>With an email, the student is invited to sign in. Without one, print a sign-in slip from their page.</DialogDescription>
          </DialogHeader>
          <StudentForm
            {...form}
            classes={classes}
            onCancel={() => setCreating(false)}
            onSubmit={(v) => add(v)}
          />
        </DialogContent>
      </Dialog>

      <AdmitTransferDialog open={admitting} onOpenChange={setAdmitting} />
      {schoolId && <SignInSlipsDialog open={!!slipsFor && slipCount(slipsFor) > 0} onOpenChange={(o) => !o && setSlipsFor(null)} schoolId={schoolId} target={slipsFor ?? { ids: [] }} />}
      <ConfirmDialog
        open={!!same}
        onOpenChange={(o) => !o && setSame(null)}
        title="Is this a different person?"
        description={same?.question}
        confirmLabel="Yes, add them"
        onConfirm={() => void (same && add(same.values, true))}
      />

      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign {selected.size} students to a class</DialogTitle>
            <DialogDescription>Students already in a class this session will be moved.</DialogDescription>
          </DialogHeader>
          <Field label="Class">
            <AppSelect value={moveTo} onChange={setMoveTo} options={classes.map((c) => ({ value: c.id, label: `${c.name} (${c.studentCount}/${c.capacity})`, group: c.level }))} placeholder="Select class" />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={autoEnroll} onCheckedChange={(c) => setAutoEnroll(!!c)} /> Register them for the class&apos;s subjects
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoveOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!moveTo || busy}
              onClick={() =>
                run(async () => {
                  await assign([...selected], moveTo, autoEnroll);
                  toast.success(`${selected.size} students assigned to ${classes.find((c) => c.id === moveTo)?.name}`);
                  setSelected(new Set());
                  setMoveOpen(false);
                })
              }
            >
              Assign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
