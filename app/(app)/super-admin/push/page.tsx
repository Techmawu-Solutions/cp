"use client";

import { useState } from "react";
import { BellRing } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/api/load-state";
import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { NOTIFICATION_META } from "@/components/layout/notification-meta";
import { DataTable } from "@/components/tables/data-table";
import { fmtDateTime } from "@/lib/helpers";
import { usePushLog, type PushLogRow } from "@/lib/sources/push-log";
import type { NotificationKind } from "@/lib/types";

const STATUS: Record<PushLogRow["status"], { label: string; variant: "secondary" | "outline" | "destructive" }> = {
  sent: { label: "Sent", variant: "secondary" },
  queued: { label: "Waiting to send", variant: "outline" },
  failed: { label: "Not sent", variant: "destructive" },
};

/**
 * Every push notification sent to people's phones and computers, one row per
 * device, newest first (BACKEND_PLAN.md section 13). Only on the server.
 */
export default function PushLogPage() {
  const { state, rows, more } = usePushLog();
  const [open, setOpen] = useState<PushLogRow | null>(null);
  return (
    <RequirePermission perm="users.update">
      <PageHeader title="Push Log" description="Notifications sent to people's phones and computers, one row per device, newest first." breadcrumbs={[{ label: "System" }, { label: "Push Log" }]} />
      {state.pending || state.error ? (
        <PageLoading state={state} />
      ) : (
        <DataTable
          rows={rows}
          search={(r) => `${r.person ?? ""} ${r.username ?? ""} ${r.title}`}
          searchPlaceholder="Search person or title"
          initialSort={{ key: "at", dir: "desc" }}
          onRowClick={setOpen}
          filters={[
            { key: "status", label: "Statuses", options: (Object.keys(STATUS) as PushLogRow["status"][]).map((s) => ({ value: s, label: STATUS[s].label })), predicate: (r, v) => r.status === v },
            { key: "kind", label: "Kinds", options: (Object.keys(NOTIFICATION_META) as NotificationKind[]).map((k) => ({ value: k, label: NOTIFICATION_META[k].label })), predicate: (r, v) => r.kind === v },
          ]}
          emptyTitle="No push notifications sent yet"
          emptyDescription="They appear here once people turn on device notifications under Preferences."
          columns={[
            { key: "at", header: "Sent", sort: (r) => r.at, cell: (r) => <span className="whitespace-nowrap tabular-nums">{fmtDateTime(r.at)}</span> },
            { key: "person", header: "To", sort: (r) => r.person ?? "", cell: (r) => r.person ?? "—" },
            { key: "device", header: "Device", cell: (r) => r.device ?? "—" },
            { key: "title", header: "Notification", cell: (r) => <span className="line-clamp-1">{r.title}</span> },
            { key: "status", header: "Status", cell: (r) => <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge> },
            { key: "school", header: "School", cell: (r) => r.school ?? "—" },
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
              <BellRing className="size-4 text-primary" /> {open?.title}
            </DialogTitle>
            <DialogDescription>{open ? `${NOTIFICATION_META[open.kind].label} · ${open.person ?? "—"}${open.username ? ` (${open.username})` : ""} · ${open.device ?? "—"} · ${fmtDateTime(open.at)}` : ""}</DialogDescription>
          </DialogHeader>
          {open?.failure && <p className="text-sm text-destructive">{open.failure}</p>}
          <p className="rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap">{open?.body}</p>
        </DialogContent>
      </Dialog>
    </RequirePermission>
  );
}
