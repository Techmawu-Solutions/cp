"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/common/page-header";
import { LinkButton } from "@/components/common/link-button";
import { DataTable } from "@/components/tables/data-table";
import { ExportButton } from "@/components/tables/export-button";
import { StatusBadge } from "@/components/common/status-badge";
import { UserAvatar } from "@/components/common/user-avatar";
import { TeacherForm } from "@/components/forms/people-forms";
import { RequirePermission } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/api/load-state";
import { useCurrentUser, useScope } from "@/lib/session";
import { generatedStaffId, nextStaffSeq } from "@/lib/staff-id";
import { useTeachersSource } from "@/lib/sources/teachers";
import { useRun } from "@/lib/use-run";
import { fmtAgo } from "@/lib/helpers";
import { displayPhone } from "@/lib/phone";

export default function TeachersPage() {
  return (
    <RequirePermission perm="teachers.view">
      <Teachers />
    </RequirePermission>
  );
}

function Teachers() {
  const { school, session } = useScope();
  const { state, rows, takenEmails, create } = useTeachersSource();
  const [, run] = useRun();
  const me = useCurrentUser();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  if (state.pending || state.error) return <PageLoading state={state} />;

  return (
    <>
      <PageHeader
        title="Teachers"
        description={`${rows.length} teachers at ${school?.shortName}. Teaching loads reflect ${session.label}.`}
        breadcrumbs={[{ label: "Teachers" }]}
        actions={
          me?.can("teachers.create") && (
            <>
              <LinkButton href="/school/teachers/import" variant="outline">
                <Upload /> Import
              </LinkButton>
              <Button onClick={() => setCreating(true)}>
                <Plus /> Add teacher
              </Button>
            </>
          )
        }
      />
      <DataTable
        rows={rows}
        search={(t) => `${t.firstName} ${t.lastName} ${t.staffNumber} ${t.specialization} ${t.username}`}
        onRowClick={(t) => router.push(`/school/teachers/${t.id}`)}
        initialSort={{ key: "name", dir: "asc" }}
        filters={[{ key: "status", label: "Statuses", options: [{ value: "active", label: "Active" }, { value: "on_leave", label: "On leave" }, { value: "inactive", label: "Inactive" }], predicate: (t, v) => t.status === v }]}
        toolbar={<ExportButton filename="teachers" header={["Staff ID", "Platform username", "Name", "Specialisation", "Email", "Phone", "Classes", "Status"]} rows={() => rows.map((t) => [t.staffNumber, t.username, `${t.title} ${t.firstName} ${t.lastName}`, t.specialization, t.email, displayPhone(t.phone), t.classCount, t.status])} />}
        columns={[
          {
            key: "name",
            header: "Teacher",
            sort: (t) => `${t.lastName} ${t.firstName}`,
            cell: (t) => (
              <div className="flex items-center gap-3">
                <UserAvatar name={`${t.firstName} ${t.lastName}`} color={t.avatarColor} size="sm" />
                <div>
                  <p className="font-medium">
                    {t.title} {t.firstName} {t.lastName}
                  </p>
                  <p className="text-xs text-muted-foreground">{t.email}</p>
                </div>
              </div>
            ),
          },
          { key: "staff", header: "Staff ID", sort: (t) => t.staffNumber, cell: (t) => (
              <div className="leading-tight">
                <code className="text-xs">{t.staffNumber}</code>
                <p className="text-[11px] text-muted-foreground">Platform: {t.username}</p>
              </div>
            ) },
          { key: "spec", header: "Specialisation", cell: (t) => t.specialization },
          { key: "phone", header: "Phone", sort: (t) => t.phone, cell: (t) => <span className="tabular-nums">{displayPhone(t.phone)}</span> },
          { key: "load", header: "Classes taught", sort: (t) => t.classCount, cell: (t) => t.classCount, className: "tabular-nums" },
          { key: "last", header: "Last active", cell: (t) => (t.lastActive ? <span className="text-xs text-muted-foreground">{fmtAgo(t.lastActive)}</span> : <StatusBadge status="invited" />) },
          { key: "status", header: "Status", cell: (t) => <StatusBadge status={t.status} /> },
        ]}
      />
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add teacher</DialogTitle>
            <DialogDescription>They&apos;ll receive an email invitation. Assign subjects from the Subjects page.</DialogDescription>
          </DialogHeader>
          <TeacherForm
            suggestedNumber={generatedStaffId(school?.shortName, nextStaffSeq(rows.map((t) => t.staffNumber), school?.shortName))}
            countryId={school?.countryId}
            takenEmails={takenEmails}
            onCancel={() => setCreating(false)}
            onSubmit={(v) =>
              run(async () => {
                const id = await create(v);
                toast.success(`${v.title} ${v.lastName} added`);
                setCreating(false);
                router.push(`/school/teachers/${id}`);
              })
            }
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
