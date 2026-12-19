"use client";

import { useState } from "react";
import { MessageSquareText } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/api/load-state";
import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { DataTable } from "@/components/tables/data-table";
import { useStore } from "@/lib/store";
import { fmtDateTime } from "@/lib/helpers";
import { useSmsLog, type SmsLogRow } from "@/lib/sources/sms";

const STATUS: Record<SmsLogRow["status"], { label: string; variant: "secondary" | "outline" | "destructive" | "default" }> = {
  delivered: { label: "Delivered", variant: "default" },
  sent: { label: "Sent", variant: "secondary" },
  queued: { label: "Waiting to send", variant: "outline" },
  failed: { label: "Not delivered", variant: "destructive" },
};

const KIND: Record<SmsLogRow["kind"], string> = { signin_code: "Sign-in code", live_absent: "Not joined a live class", live_left_early: "Left a live class early" };

/**
 * Every text the platform sent or is sending (spec section 58.1), newest
 * first: sign-in codes to guardians, with the code blanked out, and guardian
 * alerts. Each country's texts go through its own SMS partner, set in
 * Platform Settings.
 */
export default function SmsLogPage() {
  const { state, rows, more } = useSmsLog();
  const schools = useStore((s) => s.schools);
  const [open, setOpen] = useState<SmsLogRow | null>(null);
  const school = (r: SmsLogRow) => r.schoolName ?? schools.find((s) => s.id === r.schoolId)?.shortName ?? "—";
  return (
    <RequirePermission perm="users.update">
      <PageHeader title="SMS Log" description="Text messages sent to guardians, newest first — sign-in codes and live-class alerts. Sign-in codes are hidden here." breadcrumbs={[{ label: "System" }, { label: "SMS Log" }]} />
      {state.pending || state.error ? (
        <PageLoading state={state} />
      ) : (
        <DataTable
          rows={rows}
          search={(r) => `${r.to} ${r.body}`}
          searchPlaceholder="Search phone or text"
          initialSort={{ key: "at", dir: "desc" }}
          onRowClick={setOpen}
          filters={[
            { key: "status", label: "Statuses", options: (Object.keys(STATUS) as SmsLogRow["status"][]).map((s) => ({ value: s, label: STATUS[s].label })), predicate: (r, v) => r.status === v },
            { key: "kind", label: "Kinds", options: (Object.keys(KIND) as SmsLogRow["kind"][]).map((k) => ({ value: k, label: KIND[k] })), predicate: (r, v) => r.kind === v },
          ]}
          emptyTitle="No texts sent yet"
          emptyDescription="Texts appear here when, for example, a school texts sign-in codes to guardians."
          columns={[
            { key: "at", header: "Sent", sort: (r) => r.at, cell: (r) => <span className="whitespace-nowrap tabular-nums">{fmtDateTime(r.at)}</span> },
            { key: "to", header: "To", sort: (r) => r.to, cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.to}</span> },
            { key: "kind", header: "Kind", cell: (r) => KIND[r.kind] },
            { key: "status", header: "Status", cell: (r) => <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge> },
            { key: "school", header: "School", cell: school },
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
              <MessageSquareText className="size-4 text-primary" /> {open && KIND[open.kind]}
            </DialogTitle>
            <DialogDescription>
              To {open?.to} · {open && fmtDateTime(open.at)}
              {open?.deliveredAt ? ` · Delivered ${fmtDateTime(open.deliveredAt)}` : ""}
            </DialogDescription>
          </DialogHeader>
          {open?.failure && <p className="text-sm text-destructive">{open.failure}</p>}
          <p className="rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">{open?.body}</p>
        </DialogContent>
      </Dialog>
    </RequirePermission>
  );
}
