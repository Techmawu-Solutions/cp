"use client";

import { StudentName } from "@/components/common/student-name";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { BookPlus, GraduationCap, KeyRound, Pencil, UserMinus, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { StatusBadge } from "@/components/common/status-badge";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { DataTable } from "@/components/tables/data-table";
import { ClassForm } from "@/components/academic/forms";
import { isFinalLevel, levelsOf, progressionOf } from "@/lib/promotion";
import { GraduateClassDialog } from "@/components/academic/graduation";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/api/load-state";
import { useClassCandidates, useClassSource, type ClassSource, type RosterRow } from "@/lib/sources/classes";
import { useCurrentUser, useScope } from "@/lib/session";
import { useRun } from "@/lib/use-run";
import { SignInSlipsDialog } from "@/components/school/sign-in-slips";
import { Cover } from "@/components/academic/thumbnail";
import { cn } from "@/lib/utils";

export default function ClassDetailPage() {
  return (
    <RequirePermission perm="classes.view">
      <ClassDetail />
    </RequirePermission>
  );
}

function ClassDetail() {
  const { id } = useParams<{ id: string }>();
  const d = useScope();
  const source = useClassSource(id);
  const { state, cls, roster, subjects } = source;
  const [busy, run] = useRun();
  const me = useCurrentUser();
  const router = useRouter();
  const editable = useSessionEditable();
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [subjectOpen, setSubjectOpen] = useState(false);
  const [graduating, setGraduating] = useState(false);
  const [removing, setRemoving] = useState<Set<string>>(new Set());
  const [slipsFor, setSlipsFor] = useState<string[]>([]);

  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!cls) return <EmptyState title="Class not found in this session" description="Classes belong to a single academic session. Switch session or go back to the class list." action={<Button onClick={() => router.push("/school/classes")}>Back to classes</Button>} />;
  // With nobody ticked, the button covers everyone in the class who can't sign in yet.
  const needSlip = roster.filter((s) => s.needsSlip).map((s) => s.id);
  const slipIds = removing.size ? [...removing] : needSlip;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: d.school?.kind === "vacation" ? "Year Groups" : "Classes", href: "/school/classes" }, { label: cls.name }]}
        title={cls.name}
        description={`${cls.programmeName} · Class teacher: ${cls.teacherName}`}
        actions={
          editable && (
            <>
              {/* Final-year students often leave after their exams, before the year ends (spec section 22.4). */}
              {me?.can("students.promote") && d.school && d.school.kind !== "vacation" && progressionOf(d.school) === "cohort" && isFinalLevel(levelsOf(d.school), cls.level) && roster.some((s) => s.status === "active") && (
                <Button variant="outline" onClick={() => setGraduating(true)}>
                  <GraduationCap /> Graduate class
                </Button>
              )}
              {me?.can("classes.update") && (
                <Button variant="outline" onClick={() => setEditOpen(true)}>
                  <Pencil /> {d.school?.kind === "vacation" ? "Edit year group" : "Edit class"}
                </Button>
              )}
            </>
          )
        }
      />
      <SessionBanner />
      {graduating && d.schoolId && <GraduateClassDialog open onOpenChange={setGraduating} schoolId={d.schoolId} className={cls.name} students={roster} />}
      {/* The cover keeps its 16:9 shape beside the figures, instead of a thin strip across the page. */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        {cls.thumbnailUrl && <Cover url={cls.thumbnailUrl} name={cls.name} className="rounded-xl border sm:w-72 lg:w-80" />}
        <div className={cn("grid flex-1 auto-rows-fr grid-cols-2 gap-3", !cls.thumbnailUrl && "sm:grid-cols-4")}>
          <Card size="sm" className="justify-center px-4">
            <p className="text-xs text-muted-foreground">Students</p>
            <p className="text-xl font-semibold">
              {roster.length} <span className="text-sm font-normal text-muted-foreground">/ {cls.capacity}</span>
            </p>
          </Card>
          <Card size="sm" className="justify-center px-4">
            <p className="text-xs text-muted-foreground">Subjects</p>
            <p className="text-xl font-semibold">{subjects.length}</p>
          </Card>
          <Card size="sm" className="justify-center px-4">
            <p className="text-xs text-muted-foreground">Year group</p>
            <p className="text-xl font-semibold">{cls.level}</p>
          </Card>
          <Card size="sm" className="justify-center px-4">
            <p className="text-xs text-muted-foreground">Status</p>
            <p className="text-xl font-semibold">{cls.status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}</p>
          </Card>
        </div>
      </div>

      <Tabs defaultValue="students">
        <TabsList variant="line" className="mb-4">
          <TabsTrigger value="students">Students</TabsTrigger>
          <TabsTrigger value="subjects">Subjects & teachers</TabsTrigger>
        </TabsList>
        <TabsContent value="students">
          <DataTable<RosterRow>
            rows={roster}
            search={(s) => `${s.firstName} ${s.lastName} ${s.studentNumber}`}
            onRowClick={(s) => router.push(`/school/students/${s.id}`)}
            selectable={editable}
            selected={removing}
            onSelectedChange={setRemoving}
            initialSort={{ key: "name", dir: "asc" }}
            emptyTitle="No students in this class"
            emptyAction={editable && <Button onClick={() => setAddOpen(true)}>Add students</Button>}
            toolbar={
              editable && (
                <>
                  {removing.size > 0 && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={async () => {
                        if (!(await run(() => source.removeStudents([...removing])))) return;
                        toast.success(`${removing.size} students removed from ${cls.name}`);
                        setRemoving(new Set());
                      }}
                    >
                      <UserMinus /> Remove {removing.size}
                    </Button>
                  )}
                  {slipIds.length > 0 && me?.can("users.update") && (
                    <Button variant="outline" onClick={() => setSlipsFor(slipIds)}>
                      <KeyRound /> {`Sign-in slips (${slipIds.length})`}
                    </Button>
                  )}
                  <Button onClick={() => setAddOpen(true)}>
                    <UserPlus /> Add students
                  </Button>
                </>
              )
            }
            columns={[
              { key: "name", header: "Student", sort: (s) => `${s.lastName} ${s.firstName}`, cell: (s) => (<span className="inline-flex flex-wrap items-center gap-1.5"><StudentName student={s} />{s.status !== "active" && <StatusBadge status={s.status} />}</span>) },
              { key: "num", header: "Student ID", sort: (s) => s.studentNumber, cell: (s) => <code className="text-xs">{s.studentNumber}</code> },
              { key: "gender", header: "Gender", cell: (s) => (s.gender === "M" ? "Male" : "Female") },
              { key: "subjects", header: "Subjects registered", cell: (s) => s.subjectCount, className: "tabular-nums" },
              { key: "guardian", header: "Guardian", cell: (s) => (<div><p>{s.guardianName}</p><p className="text-xs text-muted-foreground">{s.guardianPhone}</p></div>) },
            ]}
          />
        </TabsContent>
        <TabsContent value="subjects">
          <Card>
            <CardHeader>
              <CardTitle>Subjects taught in {cls.name}</CardTitle>
              <CardDescription>Each subject here becomes a course with its own content, assessments, live classes and forum.</CardDescription>
              <CardAction>
                {editable && me?.can("subjects.assign") && (
                  <Button size="sm" onClick={() => setSubjectOpen(true)}>
                    <BookPlus /> Add subject
                  </Button>
                )}
              </CardAction>
            </CardHeader>
            <CardContent>
              {subjects.length === 0 ? (
                <EmptyState title="No subjects assigned" description="Add subjects and choose who teaches them." />
              ) : (
                <div className="divide-y">
                  {subjects.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                      <span className="size-3 rounded-full" style={{ background: s.color }} />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{s.name}</p>
                        <p className="text-xs text-muted-foreground">{s.teacherName}</p>
                      </div>
                      <span className="flex items-center gap-1 text-sm text-muted-foreground">
                        <Users className="size-3.5" /> {s.enrolled}/{roster.length} registered
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {d.schoolId && <SignInSlipsDialog open={slipsFor.length > 0} onOpenChange={(o) => !o && setSlipsFor([])} schoolId={d.schoolId} target={{ ids: slipsFor }} signedIn={roster.filter((s) => slipsFor.includes(s.id) && !s.needsSlip).length} />}

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit {cls.name}</DialogTitle>
          </DialogHeader>
          <ClassForm
            levels={levelsOf(d.school)}
            initial={cls}
            programmes={source.programmes}
            teachers={source.teachers}
            takenNames={source.otherNames.map((n) => n.toLowerCase())}
            onCancel={() => setEditOpen(false)}
            onSubmit={async (v) => {
              if (!(await run(() => source.update(v)))) return;
              toast.success("Class updated");
              setEditOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>

      <AddStudentsDialog source={source} open={addOpen} onOpenChange={setAddOpen} classId={cls.id} className={cls.name} capacityLeft={cls.capacity - roster.length} />
      <AddSubjectDialog source={source} open={subjectOpen} onOpenChange={setSubjectOpen} />
    </>
  );
}

function AddStudentsDialog({ source, open, onOpenChange, classId, className, capacityLeft }: { source: ClassSource; open: boolean; onOpenChange: (o: boolean) => void; classId: string; className: string; capacityLeft: number }) {
  const [busy, run] = useRun();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [autoEnroll, setAutoEnroll] = useState(true);
  const { rows: candidates, pending } = useClassCandidates(classId, q, open);
  return (
    <Dialog open={open} onOpenChange={(o) => (onOpenChange(o), !o && setPicked(new Set()))}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add students to {className}</DialogTitle>
          <DialogDescription>Students already in another class this session will be moved. {capacityLeft} places left.</DialogDescription>
        </DialogHeader>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search students" />
        <div className="max-h-72 overflow-y-auto rounded-lg border">
          {candidates.length === 0 && !pending && <p className="p-4 text-center text-sm text-muted-foreground">No students available.</p>}
          {candidates.map((s) => (
            <label key={s.id} className="flex items-center gap-3 border-b px-3 py-2 last:border-0">
              <Checkbox checked={picked.has(s.id)} onCheckedChange={(c) => setPicked((p) => { const n = new Set(p); if (c) n.add(s.id); else n.delete(s.id); return n; })} />
              <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                <StudentName student={s} /> <span className="text-xs text-muted-foreground">{s.studentNumber}</span>
              </span>
              <span className="text-xs text-muted-foreground">{s.currentClass ?? "Unplaced"}</span>
            </label>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={autoEnroll} onCheckedChange={(c) => setAutoEnroll(!!c)} />
          Also register them for all of {className}&apos;s subjects
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={picked.size === 0 || picked.size > capacityLeft || busy}
            onClick={async () => {
              if (!(await run(() => source.addStudents([...picked], autoEnroll)))) return;
              toast.success(`${picked.size} students added to ${className}`);
              setPicked(new Set());
              onOpenChange(false);
            }}
          >
            {picked.size > capacityLeft ? "Over capacity" : `Add ${picked.size || ""} students`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddSubjectDialog({ source, open, onOpenChange }: { source: ClassSource; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [busy, run] = useRun();
  const [subjectId, setSubjectId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [enrollAll, setEnrollAll] = useState(true);
  const available = source.allSubjects.filter((s) => !source.subjects.some((x) => x.subjectId === s.id));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add subject to class</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Subject">
            <AppSelect value={subjectId} onChange={setSubjectId} options={available.map((s) => ({ value: s.id, label: s.name }))} placeholder={available.length ? "Select subject" : "All subjects already added"} />
          </Field>
          <Field label="Teacher">
            <AppSelect value={teacherId} onChange={setTeacherId} options={source.teachers.map((t) => ({ value: t.id, label: `${t.title} ${t.firstName} ${t.lastName} — ${t.specialization}` }))} placeholder="Select teacher" />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={enrollAll} onCheckedChange={(c) => setEnrollAll(!!c)} /> Register every student in the class for this subject
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!subjectId || !teacherId || busy}
            onClick={async () => {
              if (!(await run(() => source.addSubject(subjectId, teacherId, enrollAll)))) return;
              toast.success("Subject added");
              setSubjectId("");
              setTeacherId("");
              onOpenChange(false);
            }}
          >
            Add subject
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
