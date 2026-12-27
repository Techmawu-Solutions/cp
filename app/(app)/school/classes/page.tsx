"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { LinkButton } from "@/components/common/link-button";
import { PageHeader } from "@/components/common/page-header";
import { DataTable } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/common/status-badge";
import { ClassForm } from "@/components/academic/forms";
import { levelsOf } from "@/lib/promotion";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { RequirePermission } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/api/load-state";
import { useClassesSource } from "@/lib/sources/classes";
import { useCurrentUser, useScope } from "@/lib/session";
import { useRun } from "@/lib/use-run";
import { Cover } from "@/components/academic/thumbnail";

export default function ClassesPage() {
  return (
    <RequirePermission perm="classes.view">
      <Classes />
    </RequirePermission>
  );
}

function Classes() {
  const d = useScope();
  const { state, rows, programmes, teachers, create } = useClassesSource();
  const [, run] = useRun();
  const me = useCurrentUser();
  const router = useRouter();
  const editable = useSessionEditable();
  // Vacation Classes: the class is the year group (spec section 49.1.4).
  const vacation = d.school?.kind === "vacation";
  const [creating, setCreating] = useState(false);

  if (state.pending || state.error) return <PageLoading state={state} />;
  return (
    <>
      <PageHeader
        title={vacation ? "Year Groups" : "Classes"}
        description={vacation ? "Open a year group to manage its students and subjects." : "Open a class to manage its students and subjects."}
        breadcrumbs={[{ label: "Academic" }, { label: vacation ? "Year Groups" : "Classes" }]}
        actions={
          editable &&
          me?.can("classes.create") && (
            <>
              {!vacation && (
                <LinkButton href="/school/classes/import" variant="outline">
                  <Upload /> Import
                </LinkButton>
              )}
              <Button onClick={() => setCreating(true)} disabled={!vacation && programmes.length === 0} title={!vacation && programmes.length === 0 ? "Create a programme first" : undefined}>
                <Plus /> {vacation ? "Add year group" : "Add class"}
              </Button>
            </>
          )
        }
      />
      <SessionBanner />
      <DataTable
        rows={rows}
        search={(c) => c.name}
        onRowClick={(c) => router.push(`/school/classes/${c.id}`)}
        initialSort={{ key: "name", dir: "asc" }}
        filters={[
          { key: "prog", label: "Programmes", options: programmes.map((p) => ({ value: p.id, label: p.name })), predicate: (c, v) => c.programmeId === v },
          { key: "level", label: "Year groups", options: [...new Set(rows.map((c) => c.level))].map((l) => ({ value: l, label: l })), predicate: (c, v) => c.level === v },
        ]}
        emptyTitle={vacation ? "No year groups in this batch" : "No classes in this session"}
        columns={[
          { key: "name", header: vacation ? "Name" : "Class", sort: (c) => c.name, cell: (c) => (<span className="flex items-center gap-2"><Cover size="icon" url={c.thumbnailUrl} name={c.name} /><span className="font-medium">{c.name}</span></span>) },
          { key: "prog", header: "Programme", sort: (c) => c.programmeName, cell: (c) => c.programmeName },
          { key: "level", header: "Year group", cell: (c) => c.level },
          { key: "teacher", header: "Class teacher", cell: (c) => c.teacherName },
          { key: "subjects", header: "Subjects", cell: (c) => c.subjectCount, className: "tabular-nums" },
          {
            key: "size",
            header: "Students",
            sort: (c) => c.studentCount,
            cell: (c) => (
              <div className="flex min-w-32 items-center gap-2">
                <Progress value={(c.studentCount / c.capacity) * 100} className="flex-1" />
                <span className="text-xs tabular-nums">
                  {c.studentCount}/{c.capacity}
                </span>
              </div>
            ),
          },
          { key: "status", header: "Status", cell: (c) => <StatusBadge status={c.status} /> },
        ]}
      />
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{vacation ? "Add year group" : "Add class"}</DialogTitle>
            <DialogDescription>For {d.session.label}.</DialogDescription>
          </DialogHeader>
          <ClassForm
            levels={levelsOf(d.school)}
            programmes={programmes}
            teachers={teachers}
            takenNames={rows.map((c) => c.name.toLowerCase())}
            onCancel={() => setCreating(false)}
            onSubmit={(v) =>
              run(async () => {
                const id = await create(v);
                toast.success(`${v.name} created`);
                setCreating(false);
                router.push(`/school/classes/${id}`);
              })
            }
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
