"use client";

import { StudentName } from "@/components/common/student-name";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Upload, ArrowRightLeft, KeyRound, LogIn } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { DataTable } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { StatusBadge } from "@/components/common/status-badge";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { StudentForm } from "@/components/forms/people-forms";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { SchoolUsernameBanner } from "@/components/school/username-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { useSchoolData } from "@/lib/queries";
import { useCurrentUser } from "@/lib/session";
import { useStore } from "@/lib/store";
import { createStudents, placeStudents } from "@/lib/actions";
import type { Student } from "@/lib/types";
import { knownPupils, nextStudentNumbers, pupilKey, studentRules, takenIndexNumbers } from "@/lib/students";
import { needsActivation } from "@/lib/activation";
import { SignInSlipsDialog } from "@/components/school/sign-in-slips";
import { AdmitTransferDialog } from "@/components/school/student-moves";

/** Student management (spec section 22). */
export default function StudentsPage() {
  return (
    <RequirePermission perm="students.view">
      <Students />
    </RequirePermission>
  );
}

function Students() {
  const d = useSchoolData();
  const me = useCurrentUser();
  const router = useRouter();
  const users = useStore((s) => s.users);
  const editable = useSessionEditable();
  const [creating, setCreating] = useState(false);
  const [admitting, setAdmitting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [moveOpen, setMoveOpen] = useState(false);
  const [slipsFor, setSlipsFor] = useState<string[]>([]);
  const [moveTo, setMoveTo] = useState("");
  const [autoEnroll, setAutoEnroll] = useState(true);

  const cls = (s: Student) => d.byId.class.get(d.classOf.get(s.id) ?? "");
  const allStudents = useStore((s) => s.students);
  const schools = useStore((s) => s.schools);
  const lastActive = (s: Student) => users.find((u) => u.id === s.userId)?.lastActive;
  const platformName = (s: Student) => users.find((u) => u.id === s.userId)?.username ?? "";
  const passwords = useStore((s) => s.passwords);
  const userOf = new Map(users.map((u) => [u.id, u]));
  const needsSlip = (s: Student) => s.status === "active" && needsActivation(userOf.get(s.userId), passwords);
  const waiting = d.students.filter(needsSlip);
  const pupils = creating && d.schoolId ? knownPupils(allStudents, schools, d.schoolId) : new Map<string, string>();
  const unplaced = d.students.filter((s) => !d.classOf.has(s.id)).length;

  return (
    <>
      <PageHeader
        title="Students"
        description={`Students placed in ${d.session.label} classes${unplaced ? `, plus ${unplaced} new students not yet in a class` : ""}.`}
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
              {me?.can("students.create") && (
                <Button onClick={() => setCreating(true)}>
                  <Plus /> Add student
                </Button>
              )}
            </>
          )
        }
      />
      <SessionBanner />
      {d.schoolId && <SchoolUsernameBanner schoolId={d.schoolId} />}
      {waiting.length > 0 && me?.can("users.update") && (
        <Alert className="mb-4">
          <KeyRound />
          <AlertTitle>{waiting.length === 1 ? "1 student needs a sign-in slip" : `${waiting.length} students need a sign-in slip`}</AlertTitle>
          <AlertDescription>
            <p>They have no email address, so they can&apos;t be invited. A printed slip gives each one a username and a one-time code.</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => setSlipsFor(waiting.map((s) => s.id))}>
              Create sign-in slips
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <DataTable
        rows={d.students}
        search={(s) => `${s.firstName} ${s.lastName} ${s.studentNumber} ${s.schoolUsername ?? ""} ${platformName(s)} ${s.indexNumber ?? ""} ${s.jhsIndexNumber ?? ""}`}
        searchPlaceholder="Search name, student ID, index number or username…"
        onRowClick={(s) => router.push(`/school/students/${s.id}`)}
        selectable={editable}
        selected={selected}
        onSelectedChange={setSelected}
        initialSort={{ key: "name", dir: "asc" }}
        filters={[
          { key: "class", label: "Classes", options: [{ value: "__none", label: "Not in a class" }, ...d.classes.map((c) => ({ value: c.id, label: c.name }))], predicate: (s, v) => (v === "__none" ? !d.classOf.has(s.id) : d.classOf.get(s.id) === v) },
          { key: "status", label: "Statuses", options: [{ value: "active", label: "Current" }, { value: "transferred", label: "Transferred" }, { value: "withdrawn", label: "Withdrawn" }, { value: "graduated", label: "Graduated" }], predicate: (s, v) => s.status === v },
          { key: "gender", label: "Genders", options: [{ value: "F", label: "Female" }, { value: "M", label: "Male" }], predicate: (s, v) => s.gender === v },
          { key: "signin", label: "Sign-in", options: [{ value: "slip", label: "Needs a sign-in slip" }, { value: "never", label: "Never signed in" }], predicate: (s, v) => (v === "slip" ? needsSlip(s) : !lastActive(s)) },
        ]}
        toolbar={
          <>
            {selected.size > 0 && editable && (
              <Button variant="outline" onClick={() => setMoveOpen(true)}>
                <ArrowRightLeft /> Assign {selected.size} to class
              </Button>
            )}
            {selected.size > 0 && me?.can("users.update") && (
              <Button variant="outline" onClick={() => setSlipsFor([...selected])}>
                <KeyRound /> {`Sign-in slips (${selected.size})`}
              </Button>
            )}
            {me?.can("students.export") && (
              <ExportButton
                filename={`students-${d.school?.shortName}`}
                header={["Student ID", "Index number", "JHS index number", "Admission year", "School username", "Platform username", "First name", "Last name", "Gender", "Date of birth", "Class", "Guardian", "Guardian phone"]}
                rows={() => d.students.map((s) => [s.studentNumber, s.indexNumber ?? "", s.jhsIndexNumber ?? "", s.admissionYear ?? "", s.schoolUsername ?? "", platformName(s), s.firstName, s.lastName, s.gender, s.dateOfBirth, cls(s)?.name ?? "", s.guardianName, s.guardianPhone])}
                onExported={(f) => useStore.getState().audit({ schoolId: d.schoolId, action: "Students exported", target: `${d.students.length} records (${f})`, category: "user" })}
              />
            )}
          </>
        }
        emptyTitle="No students in this session"
        emptyAction={<LinkButton href="/school/students/import">Import students</LinkButton>}
        columns={[
          { key: "name", header: "Student", sort: (s) => `${s.lastName} ${s.firstName}`, cell: (s) => (s.status === "active" ? <StudentName student={s} /> : <span className="flex items-center gap-2"><StudentName student={s} /><StatusBadge status={s.status} /></span>) },
          { key: "num", header: "Student ID", sort: (s) => s.studentNumber, cell: (s) => <code className="text-xs">{s.studentNumber}</code> },
          { key: "index", header: "Index no.", sort: (s) => s.indexNumber ?? "", cell: (s) => (s.indexNumber ? <code className="text-xs tracking-wide">{s.indexNumber}</code> : <span className="text-xs text-muted-foreground">Not recorded</span>) },
          {
            key: "username",
            header: "Username",
            sort: (s) => s.schoolUsername ?? `~${platformName(s)}`,
            cell: (s) => (
              <div className="leading-tight">
                {s.schoolUsername ? <code className="text-xs">{s.schoolUsername}</code> : <span className="text-xs text-muted-foreground">No school username</span>}
                <p className="text-[11px] text-muted-foreground">Platform: {platformName(s)}</p>
              </div>
            ),
          },
          { key: "class", header: "Class", sort: (s) => cls(s)?.name ?? "~", cell: (s) => cls(s)?.name ?? <StatusBadge tone="amber">Unplaced</StatusBadge> },
          { key: "gender", header: "Gender", cell: (s) => (s.gender === "M" ? "Male" : "Female") },
          { key: "subjects", header: "Subjects", sort: (s) => d.enrollments.filter((e) => e.studentId === s.id).length, cell: (s) => d.enrollments.filter((e) => e.studentId === s.id).length, className: "tabular-nums" },
          { key: "active", header: "Last active", sort: (s) => lastActive(s) ?? "", cell: (s) => { const la = lastActive(s); return la ? <span className="text-xs text-muted-foreground">{new Date(la).toLocaleDateString("en-GB")}</span> : needsSlip(s) ? <StatusBadge tone="amber">Needs slip</StatusBadge> : <StatusBadge status="invited" />; } },
        ]}
      />

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add student</DialogTitle>
            <DialogDescription>With an email, the student is invited to sign in. Without one, print a sign-in slip from their page.</DialogDescription>
          </DialogHeader>
          <StudentForm
            rulesFor={(classId) => studentRules(d.school!, d.byId.class.get(classId)?.level)}
            takenEmails={new Set(users.flatMap((u) => (u.email ? [u.email.toLowerCase()] : [])))}
            takenNumbers={new Set(allStudents.filter((s) => s.schoolId === d.schoolId).map((s) => s.studentNumber.toLowerCase()))}
            possibleMatch={(p) => pupils.get(pupilKey(p) ?? "")}
            classes={d.classes}
            previewNumber={(year) => nextStudentNumbers(d.school!, allStudents.filter((s) => s.schoolId === d.schoolId), [year])[0]!}
            takenIndexes={takenIndexNumbers(allStudents, schools)}
            onCancel={() => setCreating(false)}
            onSubmit={(v) => {
              const [s] = createStudents(d.schoolId!, d.sessionId, [{ ...v, classId: v.classId || undefined }], { autoEnroll: true });
              toast.success(`${v.firstName} ${v.lastName} added`);
              setCreating(false);
              router.push(`/school/students/${s!.id}`);
            }}
          />
        </DialogContent>
      </Dialog>

      <AdmitTransferDialog open={admitting} onOpenChange={setAdmitting} />
      {d.schoolId && <SignInSlipsDialog open={slipsFor.length > 0} onOpenChange={(o) => !o && setSlipsFor([])} schoolId={d.schoolId} studentIds={slipsFor} />}

      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign {selected.size} students to a class</DialogTitle>
            <DialogDescription>Students already in a class this session will be moved.</DialogDescription>
          </DialogHeader>
          <Field label="Class">
            <AppSelect value={moveTo} onChange={setMoveTo} options={d.classes.map((c) => ({ value: c.id, label: `${c.name} (${d.placements.filter((p) => p.classId === c.id).length}/${c.capacity})` }))} placeholder="Select class" />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={autoEnroll} onCheckedChange={(c) => setAutoEnroll(!!c)} /> Register them for the class&apos;s subjects
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoveOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!moveTo}
              onClick={() => {
                placeStudents(d.schoolId!, d.sessionId!, [...selected], moveTo, { autoEnroll });
                toast.success(`${selected.size} students assigned to ${d.byId.class.get(moveTo)?.name}`);
                setSelected(new Set());
                setMoveOpen(false);
              }}
            >
              Assign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
