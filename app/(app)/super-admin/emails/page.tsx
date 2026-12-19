"use client";

import { useState } from "react";
import { Mail } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/api/load-state";
import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { DataTable } from "@/components/tables/data-table";
import { useStore } from "@/lib/store";
import { fmtDateTime } from "@/lib/helpers";
import { useEmailOutbox, type OutboxEmailView } from "@/lib/sources/notifications";

const STATUS: Record<OutboxEmailView["status"], { label: string; variant: "secondary" | "outline" | "destructive" }> = {
  sent: { label: "Sent", variant: "secondary" },
  queued: { label: "Waiting to send", variant: "outline" },
  failed: { label: "Not sent", variant: "destructive" },
};

/**
 * Every email the platform sent or is sending: notification emails,
 * invitations and password links (with the link itself blanked out). The
 * demo has no mail server, so its emails land here and nowhere else.
 */
export default function EmailOutboxPage() {
  const { state, rows: emails, more } = useEmailOutbox();
  const schools = useStore((s) => s.schools);
  const [open, setOpen] = useState<OutboxEmailView | null>(null);
  return (
    <RequirePermission perm="users.update">
      <PageHeader title="Email Outbox" description="Emails sent to users, newest first — for example live-class alerts to students." breadcrumbs={[{ label: "System" }, { label: "Email Outbox" }]} />
      {state.pending || state.error ? (
        <PageLoading state={state} />
      ) : (
        <DataTable
          rows={emails}
          search={(e) => `${e.to} ${e.subject}`}
          searchPlaceholder="Search recipient or subject"
          initialSort={{ key: "sent", dir: "desc" }}
          onRowClick={setOpen}
          emptyTitle="No emails sent yet"
          emptyDescription="Emails appear here when, for example, a teacher starts a live class."
          columns={[
            {
              key: "sent",
              header: "Sent",
              sort: (e) => e.sentAt,
              cell: (e) => <span className="whitespace-nowrap tabular-nums">{fmtDateTime(e.sentAt)}</span>,
            },
            {
              key: "to",
              header: "To",
              sort: (e) => e.to,
              cell: (e) => <span className="break-all">{e.to}</span>,
            },
            {
              key: "subject",
              header: "Subject",
              cell: (e) => <span className="font-medium">{e.subject}</span>,
            },
            {
              key: "status",
              header: "Status",
              cell: (e) => <Badge variant={STATUS[e.status].variant}>{STATUS[e.status].label}</Badge>,
            },
            {
              key: "school",
              header: "School",
              cell: (e) => schools.find((s) => s.id === e.schoolId)?.shortName ?? "—",
            },
          ]}
        />
      )}
      {more && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={more}>
            Show more
          </Button>
        </div>
      )}
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="size-4 text-primary" /> {open?.subject}
            </DialogTitle>
            <DialogDescription>
              To {open?.to} · {open && fmtDateTime(open.sentAt)}
            </DialogDescription>
          </DialogHeader>
          {open?.failure && <p className="text-sm text-destructive">{open.failure}</p>}
          <p className="rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">{open?.body}</p>
        </DialogContent>
      </Dialog>
    </RequirePermission>
  );
}
